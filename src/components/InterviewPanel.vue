<template>
  <section
    class="interview-page-shell"
    :class="{ 'is-configuring': showSetupPanel }"
  >
    <!-- 当前模式没有可用项目/会话时，直接引导在本模式内新建。 -->
    <section
      v-if="showSetupPanel && !candidate?.project_id"
      class="interview-setup-shell"
    >
      <div class="interview-setup-card project-required-card">
        <div class="interview-setup-copy">
          <span class="setup-eyebrow">{{
            hasProject ? "还没有可用面试场次" : "还没有面试项目"
          }}</span>
          <h2>
            {{
              hasProject
                ? "在顶部选择或新建一个面试场次"
                : "新建一个面试项目开始模拟面试"
            }}
          </h2>
          <p v-if="hasProject">
            面试状态和简历保存在场次里，选择已有场次或新建场次即可继续。
          </p>
          <p v-else>
            面试项目只在模拟面试模式可见，新建项目会自动创建一个默认场次。
          </p>
        </div>
        <div class="project-required-actions">
          <button
            class="primary-button compact-button"
            type="button"
            @click="emit('open-space')"
          >
            {{ hasProject ? "打开面试空间管理" : "新建面试项目" }}
          </button>
        </div>
      </div>
    </section>

    <section v-else-if="showSetupPanel" class="interview-setup-shell">
      <div
        class="interview-setup-card interview-settings"
        :aria-busy="isPreparing"
      >
        <div :inert="isPreparing">
          <!-- 进行中的面试才提供“返回会话”；已结束的场次统一提示归档位置。 -->
          <div
            v-if="hasFinishedInterview && hasArchivedRecord"
            class="interview-archived-banner"
          >
            <div class="interview-archived-copy">
              <strong>上一场面试已结束</strong>
              <span>
                得分 {{ candidate.interview_score ?? 0 }} / 100 ·
                {{
                  candidate.interview_report_file
                    ? "报告已生成"
                    : "尚未生成报告"
                }}
              </span>
            </div>
            <button
              class="text-button interview-archived-link"
              type="button"
              @click="emit('open-history', candidate.latest_report_record_id)"
            >
              查看历史面试
            </button>
          </div>
          <div class="config-grid">
            <div class="config-item">
              <label for="interview-role">目标岗位</label>
              <select
                id="interview-role"
                class="text-input"
                :value="selectedRole"
                @change="emit('update:selectedRole', $event.target.value)"
              >
                <option v-for="role in roleChoices" :key="role" :value="role">
                  {{ role }}
                </option>
              </select>
            </div>

            <div class="config-item">
              <label for="interview-resume">上传简历（可选）</label>
              <input
                id="interview-resume"
                class="file-input"
                type="file"
                accept=".pdf,.docx,.txt,.md"
                @change="
                  emit('resume-file-change', $event.target.files?.[0] || null)
                "
              />
              <div class="config-file-meta">
                <span v-if="resumeFile">待上传：{{ resumeFile.name }}</span>
                <span v-else-if="candidate && candidate.resume_filename">
                  {{ resumeSourceLabel }}：{{ candidate.resume_filename }}
                </span>
                <span v-else>未选择简历，本轮将按岗位通用能力进行面试。</span>
              </div>
              <label v-if="resumeFile" class="resume-default-option">
                <input
                  v-model="saveResumeAsDefault"
                  type="checkbox"
                  :disabled="Boolean(loadingAction) || isTyping"
                />
                <span>同时设为项目默认简历</span>
              </label>
              <div v-if="resumeFile" class="resume-scope-tip">
                不勾选则仅覆盖当前会话，其他会话仍使用项目默认简历。
              </div>
              <div
                v-if="!resumeFile && candidate && candidate.resume_filename"
                class="config-actions"
              >
                <button
                  class="text-button"
                  type="button"
                  :disabled="loadingAction === 'resume-clear'"
                  @click="handleClearResume"
                >
                  {{ clearResumeLabel }}
                </button>
              </div>
            </div>
          </div>

          <div class="config-item interview-theme-picker">
            <label>主题模式</label>
            <div class="theme-mode-list interview-theme-list">
              <button
                v-for="item in themeCards"
                :key="item.value"
                :class="[
                  'theme-mode-card',
                  themeMode === item.value ? 'active' : '',
                ]"
                :data-theme="item.value"
                :aria-pressed="themeMode === item.value"
                @click="emit('update:themeMode', item.value)"
              >
                <strong
                  ><span class="theme-symbol" aria-hidden="true">{{
                    item.value === "serious"
                      ? "◎"
                      : item.value === "light"
                        ? "☏"
                        : "ϟ"
                  }}</span
                  >{{ item.title }}</strong
                >
                <span>{{ item.subtitle }}</span>
              </button>
            </div>
          </div>

          <div class="settings-options">
            <span class="settings-row-label">其他选项</span>
            <label class="digital-toggle-card">
              <input v-model="digitalEnabled" type="checkbox" />
              <span>
                <strong>开启数字面试官</strong>
                <small>支持面试官形象、语音播报和语音输入。</small>
              </span>
            </label>

            <div class="setup-info-banner">
              {{
                resumeFile || candidate?.resume_filename
                  ? "开始后将结合所选简历和目标岗位提问。"
                  : "如果不上传简历，系统会按岗位通用能力推进本轮面试。"
              }}
            </div>
          </div>

          <div class="interview-setup-actions">
            <button class="ghost-button" @click="handleCancelSetup">
              {{ hasActiveInterview ? "返回当前面试" : "取消" }}
            </button>
            <button
              class="primary-button interview-start-button"
              :disabled="Boolean(loadingAction) || isTyping"
              @click="handleStartInterview"
            >
              {{
                ["interview-start", "resume"].includes(loadingAction)
                  ? "准备中..."
                  : hasActiveInterview
                    ? "开始 / 重置面试"
                    : hasFinishedInterview
                      ? "开始新一轮面试"
                      : "开始本轮面试"
              }}
            </button>
          </div>
        </div>
        <div
          v-if="isPreparing"
          class="interview-preparing-mask"
          role="status"
          aria-live="polite"
        >
          <span class="interview-preparing-spinner" aria-hidden="true"></span>
          <strong>{{
            loadingAction === "resume" ? "正在解析简历…" : "正在准备面试…"
          }}</strong>
          <span>正在生成本轮面试内容，请稍候</span>
        </div>
      </div>
    </section>

    <template v-else>
      <section class="interview-session-bar">
        <div class="interview-session-meta">
          <span class="session-chip role">岗位：{{ currentRoleLabel }}</span>
          <span class="session-chip resume">{{
            hasResume ? "简历：已上传" : "简历：未上传"
          }}</span>
          <span v-if="interviewPlan.length" class="session-chip plan"
            >计划：{{ interviewPlan.length }} 个维度</span
          >
          <span v-if="configuredQuestionCount" class="session-chip plan"
            >题量：{{ configuredQuestionCount }} 题</span
          >
          <span
            v-if="candidate && candidate.interview_score"
            class="session-chip score"
            >得分：{{ candidate.interview_score }} / 100</span
          >
        </div>

        <div class="interview-session-actions">
          <!-- 从项目空间打开面试记录时是查看态，不提供数字面试官和重新配置。 -->
          <label v-if="!sessionPreview" class="digital-session-toggle">
            <input v-model="digitalEnabled" type="checkbox" />
            <span>数字面试官</span>
          </label>
          <button
            v-if="!sessionPreview"
            class="text-button"
            :disabled="Boolean(loadingAction) || isTyping"
            @click="showSetupPanel = true"
          >
            重新配置
          </button>
          <button
            v-if="candidate && !candidate.interview_finished"
            class="ghost-button interview-end-button"
            :disabled="Boolean(loadingAction) || isTyping"
            @click="handleEndInterview"
          >
            {{
              loadingAction === "interview-end" ? "结束中..." : "结束本次面试"
            }}
          </button>
        </div>
      </section>

      <section class="interview-stage-shell">
        <AgentExecutionPanel
          :events="agentEvents"
          :running="isTyping"
          :citations="currentCitations"
        />
        <!-- 查看已有面试记录时展示本轮计划明细；模拟面试入口进行中的面试不展示。 -->
        <section
          v-if="sessionPreview && interviewPlan.length"
          class="interview-plan-strip"
        >
          <span class="interview-plan-label">本轮面试计划</span>
          <span class="interview-plan-summary-text">
            {{ interviewPlanText }}
          </span>
          <el-button
            class="interview-plan-detail-button"
            link
            type="primary"
            :icon="View"
            aria-haspopup="dialog"
            @click="showPlanDialog = true"
          >
            查看详情
          </el-button>
        </section>
        <div
          :class="[
            'interview-live-layout',
            digitalEnabled ? 'with-digital' : '',
          ]"
        >
          <div class="interview-chat-stage">
            <WelcomePanel
              v-if="showWelcome"
              :title="meta.empty_title || '欢迎开始模拟面试'"
              :lines="meta.empty_description || []"
            />
            <template v-else>
              <!--
                数字面试官开启后，AI 的文字回复不再用普通 assistant 气泡展示，
                而是由 DigitalInterviewer 占据原本“AI 左侧回复区”的位置。
                用户气泡仍然保留，这样面试记录的问答关系不会丢。
              -->
              <DigitalInterviewer
                v-if="digitalEnabled"
                v-model:enabled="digitalEnabled"
                class="digital-interviewer-row"
                :speaking="isTyping"
                :latest-text="latestAssistantText"
                :latest-status="latestAssistantStatus"
                :can-resume="canResume"
                :can-retry="canRetry"
                :agent-events="agentEvents"
                :interview-plan="interviewPlan"
                @voice-input="handleVoiceInput"
                @resume-last="emit('resume-last')"
                @retry-last="emit('retry-last')"
              />
              <ChatHistory
                :messages="displayHistory"
                :can-resume="canResume"
                :can-retry="canRetry"
                @resume-last="emit('resume-last')"
                @retry-last="emit('retry-last')"
              />
            </template>
          </div>
        </div>

        <div
          v-if="candidate && candidate.interview_finished"
          class="interview-report-stage"
        >
          <section class="report-panel">
            <div class="report-action-row">
              <div class="score-card">
                本次模拟面试得分：{{ candidate.interview_score }} / 100
                <span v-if="hasArchivedRecord" class="archive-note"
                  >已归档到历史面试</span
                >
              </div>
              <div class="report-action-group">
                <button
                  v-if="hasArchivedRecord"
                  class="text-button report-history-link"
                  type="button"
                  @click="
                    emit('open-history', candidate.latest_report_record_id)
                  "
                >
                  查看历史面试
                </button>
                <a
                  v-if="candidate.interview_report_file"
                  class="text-button report-download-link"
                  :href="apiUrl('/api/interview/report/download')"
                  download
                >
                  下载最新报告
                </a>
                <button
                  v-if="candidate.interview_report"
                  class="ghost-button report-view-button"
                  type="button"
                  @click="showReportDialog = true"
                >
                  查看面试报告
                </button>
                <button
                  class="primary-button report-button"
                  :disabled="
                    Boolean(loadingAction) ||
                    isTyping ||
                    Boolean(candidate.interview_report)
                  "
                  @click="emit('generate-report')"
                >
                  {{
                    loadingAction === "report"
                      ? "生成中..."
                      : candidate.interview_report
                        ? "已生成报告"
                        : "生成面试报告"
                  }}
                </button>
              </div>
            </div>
            <div
              v-if="candidate.interview_report_file"
              class="report-file-meta"
            >
              <div>报告文件：{{ reportFileName }}</div>
            </div>
          </section>
        </div>

        <footer v-else class="chat-input-shell interview-input-shell">
          <form
            class="chat-form"
            @submit.prevent="isTyping ? emit('stop') : emit('send')"
          >
            <input
              :value="inputValue"
              class="chat-input"
              :disabled="
                !candidate ||
                !candidate.interview_started ||
                isTyping ||
                Boolean(loadingAction)
              "
              placeholder="请输入你的回答"
              @input="emit('update:inputValue', $event.target.value)"
            />
            <button
              :class="['send-button', isTyping ? 'stop-mode' : '']"
              type="submit"
              :disabled="
                !candidate ||
                !candidate.interview_started ||
                (!isTyping && (Boolean(loadingAction) || !inputValue.trim()))
              "
            >
              {{ isTyping ? "停止" : "发送" }}
            </button>
          </form>
        </footer>
      </section>
    </template>

    <el-dialog
      v-model="showReportDialog"
      width="min(760px, 92vw)"
      class="report-dialog-shell app-dialog"
      :show-close="false"
    >
      <template #header>
        <div class="dialog-header-row">
          <span class="el-dialog__title">面试报告</span>
          <button
            class="close-button"
            type="button"
            aria-label="关闭面试报告"
            @click="showReportDialog = false"
          >
            <Close />
          </button>
        </div>
      </template>
      <div class="report-dialog-toolbar">
        <a
          class="primary-button report-download-dialog-button"
          :href="apiUrl('/api/interview/report/download')"
          download
          >下载面试报告</a
        >
      </div>
      <article class="report-dialog-content">
        {{ candidate?.interview_report }}
      </article>
    </el-dialog>

    <el-dialog
      v-model="showPlanDialog"
      width="min(720px, 92vw)"
      class="plan-dialog-shell app-dialog"
      align-center
      :show-close="false"
    >
      <template #header>
        <div class="dialog-header-row">
          <span class="el-dialog__title">
            本轮面试计划（{{ interviewPlan.length }} 个维度）
          </span>
          <button
            class="close-button"
            type="button"
            aria-label="关闭本轮面试计划"
            @click="showPlanDialog = false"
          >
            <Close />
          </button>
        </div>
      </template>
      <ul class="plan-dialog-list">
        <li
          v-for="(item, index) in interviewPlan"
          :key="`${item.name || item.focus}-${index}`"
        >
          <span class="plan-dialog-index">{{ index + 1 }}</span>
          <span>{{ item.name || item.focus }}</span>
        </li>
      </ul>
    </el-dialog>
  </section>
</template>

<script setup>
import { ElMessageBox } from "element-plus";
import { Close, View } from "@element-plus/icons-vue";
import { apiUrl } from "../api/client.js";
import { computed, ref, watch } from "vue";
import { THEME_LABELS, THEME_MODES } from "../constants/app.js";
import ChatHistory from "./ChatHistory.vue";
import WelcomePanel from "./WelcomePanel.vue";
import AgentExecutionPanel from "./AgentExecutionPanel.vue";
import DigitalInterviewer from "./DigitalInterviewer.vue";

/**
 * 模拟面试面板入参。
 * @property {Object|null} candidate 当前会话候选人状态
 * @property {Array} roleOptions 可选目标岗位
 * @property {string} selectedRole 当前选中的目标岗位
 * @property {string} themeMode 当前主题模式
 * @property {Object|null} resumeFile 待上传的简历文件
 * @property {Array} history 当前面试对话历史
 * @property {Object} meta 面试模式页面文案
 * @property {boolean} showWelcome 是否展示空状态引导
 * @property {string} inputValue 面试回答输入内容
 * @property {boolean} isTyping 面试官是否正在生成回复
 * @property {string} loadingAction 当前加载动作
 * @property {boolean} canResume 最后一条回复是否可继续生成
 * @property {boolean} canRetry 最后一条回复是否可重试
 * @property {boolean} sessionPreview 是否直接展示进行中的面试会话（已结束场次走归档展示）
 * @property {boolean} hasProject 是否已有项目空间（用于区分“新建项目/新建会话”空状态）
 * @property {Array} agentEvents Agent 执行事件
 * @property {Array} currentCitations 本轮引用证据
 */
const props = defineProps({
  candidate: { type: Object, default: null },
  roleOptions: { type: Array, default: () => [] },
  selectedRole: { type: String, default: "" },
  themeMode: { type: String, default: THEME_MODES.SERIOUS },
  resumeFile: { type: [Object, null], default: null },
  history: { type: Array, default: () => [] },
  meta: { type: Object, default: () => ({}) },
  showWelcome: { type: Boolean, default: false },
  inputValue: { type: String, default: "" },
  isTyping: { type: Boolean, default: false },
  loadingAction: { type: String, default: "" },
  canResume: { type: Boolean, default: false },
  canRetry: { type: Boolean, default: false },
  sessionPreview: { type: Boolean, default: false },
  hasProject: { type: Boolean, default: false },
  agentEvents: { type: Array, default: () => [] },
  currentCitations: { type: Array, default: () => [] },
});

const emit = defineEmits([
  "update:selectedRole",
  "update:themeMode",
  "resume-file-change",
  "clear-resume",
  "start-interview",
  "end-interview",
  "generate-report",
  "cancel-setup",
  "send",
  "update:inputValue",
  "stop",
  "resume-last",
  "retry-last",
  "open-space",
  "open-history",
]);

// 纯页面展示状态和后端业务状态要分开理解。
// showSetupPanel 只是 UI 状态，不等于真正的 interview_state。
// 侧栏进入面试模式时先展示配置项；从会话或历史记录打开已有面试内容时直接展示会话。
// 需要回到进行中的面试时由配置页按钮返回。
const hasActiveInterview = computed(() =>
  Boolean(
    props.candidate?.interview_started && !props.candidate?.interview_finished,
  ),
);
const hasFinishedInterview = computed(() =>
  Boolean(props.candidate?.interview_finished),
);
// 有归档记录才提示“已归档”：旧版已结束会话可能从未生成过历史记录。
const hasArchivedRecord = computed(() =>
  Boolean(props.candidate?.latest_report_record_id),
);
// 简历上传与首题生成共用配置区域遮罩。
const isPreparing = computed(() =>
  ["interview-start", "resume"].includes(props.loadingAction),
);
const showSetupPanel = ref(!props.sessionPreview);
const showReportDialog = ref(false);
const showPlanDialog = ref(false);
const digitalEnabled = ref(false);
const saveResumeAsDefault = ref(false);

const hasResume = computed(() =>
  Boolean(
    props.resumeFile ||
    props.candidate?.resume_filename ||
    props.candidate?.resume_text,
  ),
);
const roleChoices = computed(() => [
  ...new Set(
    [
      ...props.roleOptions,
      props.selectedRole,
      props.candidate?.project_role_name,
    ].filter((role) => role && role !== "未设置岗位"),
  ),
]);
const resumeSourceLabel = computed(() =>
  props.candidate?.resume_source === "conversation" ? "会话覆盖" : "项目默认",
);
const clearResumeScope = computed(() =>
  props.candidate?.resume_source === "conversation"
    ? "conversation"
    : "project",
);
const clearResumeLabel = computed(() => {
  if (clearResumeScope.value === "project") return "清除项目默认简历";
  return props.candidate?.project_resume_filename
    ? "移除覆盖并恢复项目默认"
    : "清除会话简历";
});
const currentRoleLabel = computed(
  () =>
    props.candidate?.interview_state?.target_role ||
    props.selectedRole ||
    "未设置岗位",
);
const interviewPlan = computed(
  () => props.candidate?.interview_state?.multi_agent?.interview_plan || [],
);
// 单行展示用：把计划维度拼成一段文本，超出部分由 CSS 截断成省略号。
const interviewPlanText = computed(() =>
  interviewPlan.value
    .map((item) => item.name || item.focus)
    .filter(Boolean)
    .join("、"),
);
const configuredQuestionCount = computed(() =>
  Number(props.candidate?.interview_state?.configured_question_count || 0),
);
// 只展示报告文件名，避免把服务器绝对路径暴露在页面上。
const reportFileName = computed(() =>
  String(props.candidate?.interview_report_file || "")
    .split(/[\\/]/)
    .pop(),
);
const themeCards = computed(() => [
  { value: THEME_MODES.SERIOUS, ...THEME_LABELS[THEME_MODES.SERIOUS] },
  { value: THEME_MODES.LIGHT, ...THEME_LABELS[THEME_MODES.LIGHT] },
  { value: THEME_MODES.SPRINT, ...THEME_LABELS[THEME_MODES.SPRINT] },
]);
const latestAssistantMessage = computed(() =>
  [...props.history]
    .reverse()
    .find((message) => message.role === "assistant" && message.content),
);
const latestAssistantText = computed(() =>
  String(latestAssistantMessage.value?.content || ""),
);
const latestAssistantStatus = computed(
  () => latestAssistantMessage.value?.status || "",
);
const displayHistory = computed(() => {
  if (!digitalEnabled.value) {
    return props.history;
  }
  // 数字人模式下隐藏 assistant 气泡，避免“数字人 + AI 文本气泡”重复出现。
  return props.history.filter((message) => message.role !== "assistant");
});

// sessionPreview 表示本次进入是查看已有面试会话；侧栏模式入口会把它置回 false。
// 这里同步切换配置页与会话页，确保两种入口始终展示对应的内容。
watch(
  () => props.sessionPreview,
  (preview) => {
    showSetupPanel.value = !preview;
    // 查看态不提供数字面试官开关，同时关闭数字人展示，避免出现无法关闭的面试官。
    if (preview) {
      digitalEnabled.value = false;
    }
  },
);

// 启动请求期间停留在配置页，成功后再进入工作台，失败则保留配置页并显示错误。
watch(
  () => props.loadingAction,
  (nextValue, previousValue) => {
    if (previousValue !== "interview-start" || nextValue) {
      return;
    }
    showSetupPanel.value = !hasActiveInterview.value;
  },
);

watch(
  () => props.candidate?.interview_report,
  (reportText) => {
    if (!reportText) {
      showReportDialog.value = false;
    }
  },
);

function handleCancelSetup() {
  if (hasActiveInterview.value) {
    showSetupPanel.value = false;
    return;
  }
  emit("cancel-setup");
}

// 清除简历时区分项目默认和会话覆盖，项目级操作需要二次确认。
const handleClearResume = async () => {
  if (clearResumeScope.value === "project") {
    try {
      await ElMessageBox.confirm(
        "确认清除项目默认简历吗？继承该简历的其他会话也将不再使用它。",
        "清除默认简历",
        {
          confirmButtonText: "确认清除",
          cancelButtonText: "取消",
          type: "warning",
        },
      );
    } catch {
      return;
    }
  }
  emit("clear-resume", clearResumeScope.value);
};

// 开始面试前提交简历保存范围，让“设为项目默认”的勾选传递到业务层。
const handleStartInterview = async () => {
  const hasAnswer = props.history.some((message) => message.role === "user");
  if (hasAnswer && (hasActiveInterview.value || hasFinishedInterview.value)) {
    try {
      await ElMessageBox.confirm(
        hasActiveInterview.value || !hasArchivedRecord.value
          ? "重新开始会清空当前场次的面试记录和得分（已生成的历史报告不受影响），确认继续吗？"
          : "重新开始会清空当前场次的面试记录和得分；上一场已归档到历史面试，但未生成的报告之后将无法补生成。确认继续吗？",
        "重新开始面试",
        {
          confirmButtonText: "确认继续",
          cancelButtonText: "取消",
          type: "warning",
        },
      );
    } catch {
      return;
    }
  }
  emit("start-interview", { saveAsDefault: saveResumeAsDefault.value });
};

// 结束面试前二次确认，避免误触后无法继续作答。
const handleEndInterview = async () => {
  try {
    await ElMessageBox.confirm(
      "确认结束本次面试吗？结束后将无法继续作答，本场记录会归档到历史面试，之后仍可生成报告。",
      "结束面试",
      {
        confirmButtonText: "结束面试",
        cancelButtonText: "继续作答",
        type: "warning",
      },
    );
  } catch {
    return;
  }
  emit("end-interview");
};

function handleVoiceInput(transcript) {
  emit("update:inputValue", transcript);
}
</script>

<style scoped>
.interview-page-shell.is-configuring {
  flex: 1 1 auto;
  min-height: 0;
  height: auto;
  overflow-y: auto;
}
.interview-setup-shell {
  display: block;
  padding: 0 0 24px;
}
.interview-setup-card {
  box-sizing: border-box;
  width: min(100%, 736px);
  margin-inline: auto;
  padding: clamp(16px, 2vw, 26px);
  background: #fff;
  border: 1px solid #e4e4df;
  border-radius: 16px;
  box-shadow: 0 8px 24px rgb(0 0 0 / 6%);
  color: #171717;
}
.interview-setup-copy {
  margin-bottom: 22px;
}
.setup-eyebrow {
  font-size: 0.75rem;
  font-weight: 500;
  color: #333;
}
.interview-setup-copy h2 {
  font-size: 1.25rem;
  color: #111;
}
.interview-setup-copy p,
.config-file-meta,
.setup-info-banner,
.digital-toggle-card small {
  color: #333;
  font-size: 0.82rem;
  line-height: 1.55;
}
.config-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  align-items: start;
  gap: 16px;
}
.config-item {
  min-width: 0;
}
.config-item label,
.digital-toggle-card strong {
  color: #111;
}
.config-item :is(select, input) {
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  padding: 10px 12px;
  color: #111;
  border: 1px solid #deded9;
  border-radius: 10px;
  background: #fafaf9;
}
.file-input::file-selector-button {
  color: #111;
  background: white;
  border: 1px solid #ddd;
  border-radius: 6px;
}
.config-item .resume-default-option {
  display: flex;
  align-items: center;
  gap: 7px;
  margin-top: 10px;
  color: #333;
  font-size: 0.8rem;
  cursor: pointer;
}
.config-item .resume-default-option input {
  width: auto;
  margin: 0;
  padding: 0;
  accent-color: #171717;
}
.resume-scope-tip {
  margin-top: 6px;
  color: #666;
  font-size: 0.75rem;
  line-height: 1.5;
}
.interview-theme-picker {
  margin-top: 24px;
}
.interview-theme-list {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}
.theme-mode-card {
  padding: 14px;
  color: #111;
  border: 1px solid #ddd;
  border-radius: 12px;
  box-shadow: none;
}
.theme-mode-card[data-theme="serious"] {
  background: #eef1f5;
}
.theme-mode-card[data-theme="light"] {
  background: #f7f1e7;
}
.theme-mode-card[data-theme="sprint"] {
  background: #eaf2ee;
}
.theme-mode-card.active {
  border-color: #202020;
}
.theme-mode-card strong,
.theme-mode-card span {
  color: #171717;
}
.digital-toggle-card,
.setup-info-banner {
  background: #fafaf9;
  border: 1px solid #e3e3df;
  border-radius: 10px;
  padding: 12px 15px;
}
.digital-toggle-card {
  margin-top: 20px;
}
.digital-toggle-card input {
  accent-color: #171717;
}
.setup-info-banner {
  border-style: dashed;
}
.interview-setup-actions {
  display: flex;
  flex-flow: row wrap;
  justify-content: flex-end;
  gap: 8px;
}
.interview-setup-actions button {
  width: auto;
  border-radius: 9px;
  padding: 10px 16px;
  box-shadow: none;
}
.interview-setup-actions .ghost-button {
  color: #111;
  background: white;
  border: 1px solid #ddd;
}
@media (max-width: 700px) {
  .config-grid,
  .interview-theme-list {
    grid-template-columns: 1fr;
  }
}

/* 配置分区共用标签列，使上传、主题和其他选项沿同一条基线排列。 */
.interview-setup-card.interview-settings {
  width: 100%;
  max-width: 1400px;
  padding: 16px;
  margin-inline: auto;
  /* background: transparent; */
  border: 1px solid #e6e6e4;
  border-radius: 14px;
  box-shadow: 0 1px 2px rgba(17, 17, 17, 0.03);
}
.interview-settings .config-grid {
  display: block;
}
.interview-settings .config-item,
.interview-settings .settings-options {
  display: grid;
  grid-template-columns: minmax(130px, 19%) minmax(0, 1fr);
  column-gap: 24px;
  row-gap: 6px;
  padding-block: clamp(10px, 1.8vh, 18px);
  border-bottom: 1px solid #eaeae7;
  margin: 0;
  align-items: start;
}
.interview-settings .config-item > label,
.settings-row-label {
  grid-column: 1;
  grid-row: 1;
  padding-top: 14px;
  font-weight: 600;
  color: #111;
}
.interview-settings .config-item > :not(label),
.interview-settings .config-item > label.resume-default-option,
.settings-options > :not(.settings-row-label) {
  grid-column: 2;
}
.interview-settings .config-item > label.resume-default-option {
  grid-row: auto;
  padding: 0;
}
.interview-settings :is(.text-input, .file-input) {
  min-height: 42px;
  border-radius: 15px;
  background: #fbfbfa;
}
.interview-settings .interview-theme-list {
  gap: 20px;
}
.interview-settings .theme-mode-card {
  padding: 14px;
  min-height: 92px;
  border-radius: 18px;
  background: #fff;
}
.interview-settings .theme-mode-card.active {
  background: #fafaf8;
  border-color: #111;
}
.interview-settings .theme-mode-card strong {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 8px;
}
.interview-settings .theme-symbol {
  display: inline-grid;
  place-items: center;
  flex: none;
  width: 40px;
  height: 40px;
  border-radius: 12px;
  background: #efefed;
  font-size: 24px;
}
.interview-settings .digital-toggle-card {
  margin: 0;
  padding: 12px 16px;
  border-radius: 12px;
}
.interview-settings .setup-info-banner {
  margin: 6px 0 0;
  padding: 10px 16px;
  background: #fbfbfa;
}
.interview-settings .interview-setup-actions {
  padding-top: 14px;
  margin-top: 12px;
  border-top: 0;
}
.interview-settings .interview-setup-actions button {
  padding: 10px 20px;
  border-radius: 15px;
}
@media (max-width: 1000px) {
  .interview-settings .interview-theme-list {
    grid-template-columns: 1fr;
  }
}
@media (max-width: 640px) {
  .interview-settings .config-item,
  .interview-settings .settings-options {
    grid-template-columns: minmax(0, 1fr);
    padding-block: 20px;
  }
  .interview-settings .config-item > :not(label),
  .interview-settings .config-item > label.resume-default-option,
  .settings-options > :not(.settings-row-label) {
    grid-column: 1;
  }
  .interview-settings .config-item > label,
  .settings-row-label {
    padding-top: 0;
  }
}

@media (min-width: 1001px) and (max-height: 850px) {
  .interview-settings .config-item,
  .interview-settings .settings-options {
    padding-block: 8px;
  }
  .interview-settings .theme-mode-card {
    min-height: 80px;
    padding: 10px 12px;
  }
  .interview-settings .theme-symbol {
    width: 30px;
    height: 30px;
    font-size: 20px;
  }
  .interview-settings .config-file-meta {
    margin-top: 0;
  }
  .interview-settings .config-actions .text-button {
    padding-block: 0;
  }
  .interview-settings .interview-setup-actions {
    margin-top: 8px;
    padding-top: 10px;
  }
}

.interview-settings {
  position: relative;
}
.interview-preparing-mask {
  position: absolute;
  inset: 0;
  z-index: 30;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  gap: 14px;
  background: rgb(247 247 246 / 94%);
  color: #111;
  border-radius: 12px;
  text-align: center;
  padding: 24px;
}
.interview-preparing-spinner {
  width: 32px;
  height: 32px;
  border: 3px solid #ddd;
  border-top-color: #111;
  border-radius: 50%;
  animation: interview-preparing-spin 0.8s linear infinite;
}
@keyframes interview-preparing-spin {
  to {
    transform: rotate(360deg);
  }
}
@media (prefers-reduced-motion: reduce) {
  .interview-preparing-spinner {
    animation-duration: 2s;
  }
}

/* 已结束场次的归档提示：配置页顶部横幅与结算卡片内的状态标签。 */
.interview-archived-banner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 16px;
  margin-bottom: 12px;
  padding: 12px 16px;
  border: 1px solid #ecd9b6;
  border-radius: 12px;
  background: #fdf6e7;
}
.interview-archived-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.interview-archived-copy strong {
  color: #7a5410;
  font-size: 0.88rem;
}
.interview-archived-copy span {
  color: #8a6a2f;
  font-size: 0.78rem;
}
.interview-archived-link {
  flex: none;
  padding: 0;
  color: #7a5410;
}
.archive-note {
  margin-left: 10px;
  padding: 2px 8px;
  border-radius: 999px;
  background: #fdf6e7;
  color: #8a6a2f;
  font-size: 0.72rem;
}
</style>
