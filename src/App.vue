<template>
  <div
    class="app-root-wrapper"
    v-loading="bootstrapping"
    element-loading-text="正在加载智能面试辅导系统..."
    element-loading-background="rgba(255, 255, 255, 0.85)"
  >
    <aside v-if="isDemo" class="demo-notice">
      演示模式 · 使用模拟数据，服务重启后清空。请勿输入真实密码或上传个人简历。
    </aside>

    <!-- 未登录时只展示登录/注册页，登录成功后才进入系统工作台。 -->
    <AuthView
      v-if="!auth.authenticated"
      :auth-mode="authMode"
      :login-form="loginForm"
      :register-form="registerForm"
      :loading-action="loadingAction"
      :error-message="errorMessage"
      @update:authMode="setAuthMode"
      @update:loginForm="setLoginForm"
      @update:registerForm="setRegisterForm"
      @login="login"
      @register="register"
    />

    <div v-else :class="['app-theme-shell', `theme-${themeMode}`]">
      <OnboardingModal
        v-if="showOnboarding"
        @skip="handleSkipOnboarding"
        @choose="handleGuideChoose"
      />

      <!-- 首页落地页：给用户一个明确入口，避免一打开就进入空聊天框。 -->
      <LandingView
        v-if="isLandingRoute"
        :auth="auth"
        :history-count="historyTotal"
        :project-count="workspace.projects.length"
        :conversation-count="conversationCount"
        :role-options="meta.role_options"
        @open-mode="openMode"
        @quick-question="startQuickQuestion"
        @open-role="startRoleInterview"
      />

      <!-- 后台页面：根据用户角色进入管理员后台或面试官后台。 -->
      <PlatformView
        v-else-if="isPlatformRoute"
        :auth="auth"
        @back="openMode(QA_MODE)"
        @roles-updated="handleRolesUpdated"
      />

      <div
        v-else
        class="app-shell"
        :class="{ 'sidebar-collapsed': sidebarCollapsed }"
        :style="{ '--sidebar-width': `${sidebarWidth}px` }"
      >
        <!-- 左侧侧边栏：承载用户信息、知识库导入、项目/会话、模式切换、LangSmith 开关。 -->
        <AppSidebar
          :collapsed="sidebarCollapsed"
          @toggle-collapse="sidebarCollapsed = !sidebarCollapsed"
          :auth="auth"
          :workspace="workspace"
          :role-options="meta.role_options"
          :langsmith="langsmith"
          :langsmith-status="langsmithStatus"
          :loading-action="loadingAction"
          :is-typing="isTyping"
          :mode="mode"
          :history-count="historyTotal"
          @go-landing="goLanding"
          @open-mode="openMode"
          @open-platform="openPlatform"
          @logout="logout"
          @create-project="handleCreateProject"
          @activate-project="handleActivateProject"
          @rename-project="handleRenameProject"
          @toggle-pin-project="handleTogglePinProject"
          @delete-project="handleDeleteProject"
          @create-conversation="handleCreateConversation"
          @activate-conversation="handleActivateConversation"
          @rename-conversation="handleRenameConversation"
          @toggle-pin-conversation="handleTogglePinConversation"
          @delete-conversation="handleDeleteConversation"
          @update:langsmith="setLangsmith"
          @save-langsmith="saveLangSmith"
        />

        <!-- 拖拽条：pointerdown 后监听 pointermove，实现侧边栏弹性宽度。 -->
        <div
          class="sidebar-resizer"
          title="拖动调整侧边栏宽度"
          @pointerdown="startSidebarResize"
        />

        <main class="main-panel">
          <!-- 顶部标题区：当前模式标题 + 天气信息 + 生成状态提示。 -->
          <ModeHeader
            :meta="activeModeMeta"
            :weather="weather"
            :progress-message="
              firstReplySeconds !== null
                ? `等待 AI 回复 · ${firstReplySeconds} 秒`
                : mode === QA_MODE
                  ? ''
                  : progressMessage
            "
          />

          <div v-if="errorMessage" class="error-banner" role="alert">
            <span>{{ errorMessage }}</span>
            <button
              class="error-banner-close"
              type="button"
              title="关闭提示"
              aria-label="关闭错误提示"
              @click="dismissError"
            >
              ×
            </button>
          </div>

          <!-- 问答模式：技术问答、知识库检索、流式回复都从这里进入。 -->
          <QaView
            v-if="mode === QA_MODE"
            :key="workspace.active_conversation_id"
            :candidate="candidate"
            :history="candidate?.qa_history || []"
            :meta="meta.qa"
            :show-welcome="(candidate?.qa_history || []).length === 0"
            :input-value="qaInput"
            :is-typing="isTyping"
            :loading-action="loadingAction"
            :can-resume="canResumeCurrentReply"
            :can-retry="canRetryCurrentReply"
            :agent-events="agentEvents"
            :current-citations="currentCitations"
            :has-project="hasProjects"
            @clear-history="clearQaHistory"
            @send="sendQaMessage"
            @update:inputValue="setQaInput"
            @stop="requestStopTyping"
            @resume-last="resumeQaReply"
            @retry-last="retryQaReply"
          />

          <!-- 模拟面试模式：岗位选择、简历上传、数字面试官、面试聊天和报告生成。 -->
          <InterviewView
            v-else-if="mode === INTERVIEW_MODE"
            :key="`interview-${mode}-${workspace.active_conversation_id}`"
            :candidate="candidate"
            :role-options="meta.role_options"
            :selected-role="selectedRole"
            :theme-mode="themeMode"
            :resume-file="resumeFile"
            :history="candidate?.interview_history || []"
            :meta="meta.interview"
            :show-welcome="
              (candidate?.interview_history || []).length === 0 &&
              !candidate?.interview_started
            "
            :input-value="interviewInput"
            :is-typing="isTyping"
            :loading-action="loadingAction"
            :can-resume="canResumeCurrentReply"
            :can-retry="canRetryCurrentReply"
            :session-preview="interviewSessionPreview"
            :has-project="hasProjects"
            :agent-events="agentEvents"
            :current-citations="currentCitations"
            @update:selectedRole="setSelectedRole"
            @update:themeMode="setThemeMode"
            @resume-file-change="setResumeFile"
            @clear-resume="clearResume"
            @start-interview="startInterview"
            @end-interview="endInterview"
            @generate-report="generateReport"
            @cancel-setup="goLanding"
            @send="sendInterviewMessage"
            @update:inputValue="setInterviewInput"
            @stop="requestStopTyping"
            @resume-last="resumeInterviewReply"
            @retry-last="retryInterviewReply"
          />

          <!-- 历史面试模式：查看和恢复历史面试报告。 -->
          <HistoryView
            v-else
            :records="historyRecords"
            :selected-record="selectedHistoryRecord"
            :loading-action="loadingAction"
            :is-typing="isTyping"
            :total="historyTotal"
            :page="historyPage"
            :page-size="historyPageSize"
            @refresh-history="loadHistoryRecords"
            @open-record="handleOpenHistoryRecord"
            @restore-record="handleRestoreHistoryRecord"
            @change-page="selectHistoryPage"
          />
        </main>
      </div>
    </div>
  </div>
</template>

<script setup>
const isDemo = import.meta.env.VITE_INTERVIEW_DEMO;
import { ElMessageBox } from "element-plus";
import { computed, defineAsyncComponent, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { HISTORY_MODE, INTERVIEW_MODE, QA_MODE } from "./constants.js";
import AppSidebar from "./components/AppSidebar.vue";
import ModeHeader from "./components/ModeHeader.vue";
import OnboardingModal from "./components/OnboardingModal.vue";
import { useInterviewApp } from "./composables/useInterviewApp.js";

// App.vue 是整个前端应用的入口编排层。
// 这里最重要的职责不是写细节逻辑，而是：
// 1. 决定当前该显示哪个大页面
// 2. 把状态和动作分发给下层页面
// 3. 同步路由和工作台模式
const AuthView = defineAsyncComponent(() => import("./views/AuthView.vue"));
const HistoryView = defineAsyncComponent(
  () => import("./views/HistoryView.vue"),
);
const InterviewView = defineAsyncComponent(
  () => import("./views/InterviewView.vue"),
);
const LandingView = defineAsyncComponent(
  () => import("./views/LandingView.vue"),
);
const QaView = defineAsyncComponent(() => import("./views/QaView.vue"));
const PlatformView = defineAsyncComponent(
  () => import("./views/PlatformView.vue"),
);

const app = useInterviewApp();
const router = useRouter();
const route = useRoute();

const {
  bootstrapping,
  auth,
  historyRecords,
  historyTotal,
  historyPage,
  historyPageSize,
  workspace,
  meta,
  authMode,
  loginForm,
  registerForm,
  loadingAction,
  errorMessage,
  themeMode,
  langsmith,
  langsmithStatus,
  mode,
  activeModeMeta,
  weather,
  progressMessage,
  firstReplySeconds,
  candidate,
  qaInput,
  isTyping,
  canResumeCurrentReply,
  canRetryCurrentReply,
  interviewInput,
  selectedRole,
  resumeFile,
  selectedHistoryRecord,
  agentEvents,
  currentCitations,
  refreshBootstrapData,
  refreshRoleOptions,
  dismissError,
} = app;

// computed 适合表达“由已有状态推出来的结果”。
const isLandingRoute = computed(() => route.name === "landing");
const isPlatformRoute = computed(() => route.name === "platform");
const showOnboarding = computed(
  () =>
    app.auth.value?.authenticated &&
    !app.workspace.value?.onboarding_completed &&
    route.name === "landing",
);
const conversationCount = computed(() =>
  (app.workspace.value?.projects || []).reduce(
    (total, project) => total + (project.conversations?.length || 0),
    0,
  ),
);
// 项目已存在但没有会话时，空状态应引导“新建会话”而不是“新建项目”。
const hasProjects = computed(
  () => (app.workspace.value?.projects || []).length > 0,
);
const sidebarCollapsed = ref(false);
// 只有“恢复历史面试”这类显式操作才强制展示已结束的面试会话，普通切换页面重新进入时展示配置页。
const interviewSessionPreview = ref(false);
const sidebarWidth = ref(
  typeof window !== "undefined"
    ? Number(window.localStorage.getItem("interview-sidebar-width")) || 268
    : 268,
);

// 侧边栏宽度限制：最大不超过屏幕 25%，避免把右侧聊天区挤没。
function getSidebarBounds() {
  if (typeof window === "undefined") {
    return { minWidth: 220, maxWidth: 320 };
  }
  const maxWidth = Math.floor(window.innerWidth * 0.25);
  const minWidth = Math.min(220, maxWidth);
  return { minWidth, maxWidth };
}

// normalize 可以理解为“兜底校正”，把用户拖出来的宽度限制在合理范围内。
function normalizeSidebarWidth(width) {
  const { minWidth, maxWidth } = getSidebarBounds();
  return Math.min(Math.max(width, minWidth), maxWidth);
}

// pointer 事件比 mouse 事件更通用，鼠标、触控板、触屏都能覆盖。
function startSidebarResize(event) {
  event.preventDefault();
  event.currentTarget.setPointerCapture?.(event.pointerId);
  const onMove = (moveEvent) => {
    sidebarWidth.value = normalizeSidebarWidth(moveEvent.clientX);
  };
  const onUp = () => {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(
        "interview-sidebar-width",
        String(sidebarWidth.value),
      );
    }
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onUp);
  };
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp, { once: true });
  window.addEventListener("pointercancel", onUp, { once: true });
}

// URL 里有 /workspace/qa、/workspace/interview、/workspace/history 时，同步到 Pinia 里的 mode。
function syncModeFromRoute() {
  const nextMode = route.params.mode;
  if (
    typeof nextMode === "string" &&
    [QA_MODE, INTERVIEW_MODE, HISTORY_MODE].includes(nextMode)
  ) {
    app.setMode(nextMode);
  }
}

// 路由与权限的统一处理入口：bootstrap 完成后补跑一次，避免首屏深链被登录态覆盖。
const syncRouteState = () => {
  if (bootstrapping.value) {
    return;
  }
  // 路由守卫的轻量实现：没有后台角色的用户不能进入 /platform。
  if (
    route.name === "platform" &&
    !["interviewer", "admin"].includes(app.auth.value?.user?.role)
  ) {
    router.replace("/");
    return;
  }
  // 面试官不能进入管理员后台，只能回到 interviewer 工作台。
  if (
    route.name === "platform" &&
    route.params.console === "admin" &&
    app.auth.value?.user?.role !== "admin"
  ) {
    router.replace("/platform/interviewer/workspace");
    return;
  }
  syncModeFromRoute();
  // 离开面试页面后，下一次进入应回到正常的配置/进行中判断。
  if (route.params.mode !== INTERVIEW_MODE) {
    interviewSessionPreview.value = false;
  }
};

/**
 * 根据会话自身的问答/面试内容决定打开哪个模式，避免沿用历史遗留的 preferred_mode。
 * @param {Object|null} candidateData 当前会话的候选人状态
 * @param {string} [preferredMode] 会话保存的偏好模式
 * @returns {{ mode: string, hasInterviewContent: boolean }} 目标模式及是否有面试内容
 */
const resolveConversationEntry = (candidateData, preferredMode) => {
  const hasInterviewContent = Boolean(
    candidateData?.interview_started ||
    candidateData?.interview_finished ||
    candidateData?.interview_report ||
    (candidateData?.interview_history || []).length,
  );
  const hasQaContent = (candidateData?.qa_history || []).length > 0;
  const validPreferred = [QA_MODE, INTERVIEW_MODE].includes(preferredMode)
    ? preferredMode
    : "";
  let mode = validPreferred || QA_MODE;
  if (hasInterviewContent && hasQaContent) {
    mode = validPreferred || INTERVIEW_MODE;
  } else if (hasInterviewContent) {
    mode = INTERVIEW_MODE;
  } else if (hasQaContent) {
    mode = QA_MODE;
  }
  return { mode, hasInterviewContent };
};

/**
 * 切换工作台模式，并同步路由与会话偏好。
 * @param {string} targetMode 目标模式
 * @param {{ sessionPreview?: boolean }} [options={}] sessionPreview 为 true 时直接展示已有面试会话
 * @returns {Promise<void>}
 */
async function openMode(targetMode, options = {}) {
  if (isTyping.value || loadingAction.value) return;

  // 面试进行中离开拦截：用户确认则先结束面试再跳转，取消则留在当前页面。
  if (
    mode.value === INTERVIEW_MODE &&
    targetMode !== INTERVIEW_MODE &&
    candidate.value?.interview_started &&
    !candidate.value?.interview_finished
  ) {
    try {
      await ElMessageBox.confirm(
        "当前有一场面试正在进行中，离开此页面将自动结束本次面试，确定继续吗？",
        "离开面试",
        {
          confirmButtonText: "离开并结束",
          cancelButtonText: "留在面试",
          type: "warning",
        },
      );
    } catch {
      return;
    }
    const ended = await endInterview();
    if (!ended) {
      return;
    }
  }

  // 侧栏模式入口默认先展示配置页；从会话或历史记录显式打开已有面试内容时才直接展示会话。
  interviewSessionPreview.value =
    Boolean(options.sessionPreview) && targetMode === INTERVIEW_MODE;
  if (targetMode === INTERVIEW_MODE) {
    await refreshRoleOptions({ silent: true });
  }
  await router.push(`/workspace/${targetMode}`);
  app.setMode(targetMode);
  // 历史模式只是查看入口，不写入会话偏好，避免切换会话时被反复带回历史页。
  if (
    targetMode !== HISTORY_MODE &&
    app.workspace.value?.active_conversation_id
  ) {
    app.updateConversationMode(
      app.workspace.value.active_conversation_id,
      targetMode,
    );
  }
  if (targetMode === HISTORY_MODE) {
    app.loadHistoryRecords();
  }
}

async function goLanding() {
  await router.push("/");
}

// 后台分两种入口：admin 看平台治理，interviewer 看企业面试业务。
async function openPlatform(
  consoleType = auth.value?.user?.role === "admin" ? "admin" : "interviewer",
) {
  const defaultSection = consoleType === "admin" ? "overview" : "workspace";
  await router.push(`/platform/${consoleType}/${defaultSection}`);
}

// 后台更新岗位/题库后，前台目标岗位列表需要重新拉取。
async function handleRolesUpdated() {
  await refreshRoleOptions({ silent: true });
  await refreshBootstrapData();
}

async function handleSkipOnboarding() {
  await app.completeOnboarding(true);
}

async function handleGuideChoose(targetMode) {
  await app.completeOnboarding(true);
  await openMode(targetMode);
}

/**
 * 创建项目空间，并通过回调通知表单是否成功。
 * @param {Object} payload 项目名称与岗位信息
 * @param {(success: boolean) => void} done 创建结果回调
 * @returns {Promise<void>}
 */
async function handleCreateProject(payload, done) {
  try {
    await app.createProject(payload);
    done(true);
    if (route.name === "landing") {
      await openMode(QA_MODE);
    }
  } catch {
    done(false);
  }
}

/**
 * 激活项目并打开其当前会话。
 * @param {string} projectId 项目 ID
 * @returns {Promise<void>}
 */
async function handleActivateProject(projectId) {
  try {
    await app.activateProject(projectId);
    const entry = resolveConversationEntry(
      app.candidate.value,
      app.activeConversation.value?.preferred_mode,
    );
    await openMode(entry.mode, {
      sessionPreview:
        entry.mode === INTERVIEW_MODE && entry.hasInterviewContent,
    });
  } catch {
    // 切换失败的错误提示已由 composable 写入，这里保持当前页面不跳转。
    return;
  }
}

/**
 * 更新项目空间，并保留编辑表单的成败状态。
 * @param {string} projectId 项目 ID
 * @param {Object} payload 项目名称与岗位信息
 * @param {(success: boolean) => void} done 更新结果回调
 * @returns {Promise<void>}
 */
async function handleRenameProject(projectId, payload, done) {
  try {
    await app.renameProject(projectId, payload);
    done(true);
  } catch {
    done(false);
  }
}

async function handleTogglePinProject(projectId) {
  await app.togglePinProject(projectId);
}

async function handleDeleteProject(projectId) {
  try {
    await ElMessageBox.confirm(
      "确认删除这个项目吗？项目下的会话状态会一起移除。",
      "删除项目",
      {
        confirmButtonText: "确认删除",
        cancelButtonText: "取消",
        type: "warning",
        beforeClose: async (action, instance, done) => {
          if (instance.confirmButtonLoading) return;
          if (action !== "confirm") {
            done();
            return;
          }
          instance.confirmButtonLoading = true;
          instance.confirmButtonText = "删除中…";
          try {
            await app.deleteProject(projectId);
            done();
          } catch (error) {
            instance.message = error.message || "删除失败，请重试。";
          } finally {
            instance.confirmButtonLoading = false;
            instance.confirmButtonText = "确认删除";
          }
        },
      },
    );
  } catch {
    return;
  }
  if (route.name !== "landing") {
    await router.push(`/workspace/${app.mode.value}`);
  }
}

async function handleCreateConversation(projectId, name, done) {
  try {
    await app.createConversation(projectId, name);
    done(true);
    // 在历史页新建会话后也要切回该会话对应的模式，否则主区会一直停在历史记录。
    const entry = resolveConversationEntry(
      app.candidate.value,
      app.activeConversation.value?.preferred_mode,
    );
    await openMode(entry.mode, {
      sessionPreview:
        entry.mode === INTERVIEW_MODE && entry.hasInterviewContent,
    });
  } catch {
    done(false);
  }
}

/**
 * 激活会话，并按会话内容打开对应模式；有面试内容时直接展示面试会话。
 * @param {string} conversationId 会话 ID
 * @returns {Promise<void>}
 */
async function handleActivateConversation(conversationId) {
  try {
    await app.activateConversation(conversationId);
  } catch {
    // 激活失败时错误提示已由 composable 写入，这里直接中断，避免跳到一个不存在的会话。
    return;
  }
  // 激活被全局加载状态拦截时，active_conversation_id 不会变化，此时不应切换页面。
  if (app.workspace.value?.active_conversation_id !== conversationId) {
    return;
  }
  const entry = resolveConversationEntry(
    app.candidate.value,
    app.activeConversation.value?.preferred_mode,
  );
  await openMode(entry.mode, {
    sessionPreview: entry.mode === INTERVIEW_MODE && entry.hasInterviewContent,
  });
}

async function handleRenameConversation(conversationId, name, done) {
  try {
    await app.renameConversation(conversationId, name);
    done(true);
  } catch {
    done(false);
  }
}

async function handleTogglePinConversation(conversationId) {
  await app.togglePinConversation(conversationId);
}

async function handleDeleteConversation(conversationId) {
  try {
    await ElMessageBox.confirm(
      "确认删除这个会话吗？该会话下的问答和面试状态会一并移除。",
      "删除会话",
      {
        confirmButtonText: "确认删除",
        cancelButtonText: "取消",
        type: "warning",
        beforeClose: async (action, instance, done) => {
          if (instance.confirmButtonLoading) return;
          if (action !== "confirm") {
            done();
            return;
          }
          instance.confirmButtonLoading = true;
          instance.confirmButtonText = "删除中…";
          try {
            await app.deleteConversation(conversationId);
            done();
          } catch (error) {
            instance.message = error.message || "删除失败，请重试。";
          } finally {
            instance.confirmButtonLoading = false;
            instance.confirmButtonText = "确认删除";
          }
        },
      },
    );
  } catch {
    return;
  }
  if (route.name !== "landing") {
    await router.push(`/workspace/${app.mode.value}`);
  }
}

async function handleOpenHistoryRecord(recordId) {
  if (mode.value !== HISTORY_MODE) await openMode(HISTORY_MODE);
  await app.openHistoryRecord(recordId);
}

// 恢复成功后同步地址，刷新页面时仍停留在面试模式。
async function handleRestoreHistoryRecord(recordId) {
  if (await app.restoreHistoryRecord(recordId)) {
    // 恢复历史面试是显式查看已结束的面试，需要保留面试会话视图。
    interviewSessionPreview.value = true;
    await router.push(`/workspace/${INTERVIEW_MODE}`);
  }
}

// 首页快捷提问：先把问题写入输入框，再跳转到问答模式。
async function startQuickQuestion(question) {
  app.setQaInput(question);
  await openMode(QA_MODE);
}

// 首页快捷开始面试：先设置岗位，再进入模拟面试模式。
async function startRoleInterview(role) {
  app.setSelectedRole(role);
  await openMode(INTERVIEW_MODE);
}

onMounted(() => {
  // Vue 生命周期：组件挂载后执行首屏初始化请求。
  // 这里会调用 /api/bootstrap，拿到登录态、用户信息、工作区、天气、页面配置。
  sidebarWidth.value = normalizeSidebarWidth(sidebarWidth.value);
  app.bootstrap();
});

watch(() => route.fullPath, syncRouteState, { immediate: true });

// bootstrap 返回的会话模式可能覆盖 URL，初始化完成后以当前地址为准。
watch(bootstrapping, (value) => {
  if (!value) {
    syncRouteState();
  }
});

// 登录、登出或角色变化后重新校验路由，避免深链 URL 与登录态不一致。
watch(
  () => [auth.value?.authenticated, auth.value?.user?.role],
  () => syncRouteState(),
);

const {
  login,
  register,
  setAuthMode,
  setLoginForm,
  setRegisterForm,
  logout,
  setLangsmith,
  saveLangSmith,
  clearQaHistory,
  sendQaMessage,
  requestStopTyping,
  resumeQaReply,
  retryQaReply,
  setSelectedRole,
  setThemeMode,
  setResumeFile,
  clearResume,
  startInterview,
  endInterview,
  generateReport,
  sendInterviewMessage,
  setInterviewInput,
  resumeInterviewReply,
  retryInterviewReply,
  loadHistoryRecords,
  selectHistoryPage,
  setQaInput,
} = app;
</script>
