<template>
  <!-- 模式空间栏：项目与会话按模式隔离，统一从这里切换、新建和管理。 -->
  <section class="mode-space-bar">
    <div class="mode-space-heading">
      <strong>{{ modeLabel }}</strong>
      <span class="mode-space-hint">{{ modeHint }}</span>
    </div>
    <div class="mode-space-controls" :inert="disabled">
      <el-select
        :key="projectSelectKey"
        :model-value="resolvedProjectId"
        class="mode-space-select"
        size="small"
        placeholder="选择项目"
        :disabled="disabled || !projects.length"
        @change="handleProjectChange"
      >
        <el-option
          v-for="project in projects"
          :key="project.id"
          :label="project.name"
          :value="project.id"
        />
      </el-select>
      <el-select
        :key="conversationSelectKey"
        :model-value="resolvedConversationId"
        class="mode-space-select"
        size="small"
        :placeholder="conversationPlaceholder"
        :disabled="disabled || !activeConversations.length"
        @change="handleConversationChange"
      >
        <el-option
          v-for="conversation in activeConversations"
          :key="conversation.id"
          :label="conversationOptionLabel(conversation)"
          :value="conversation.id"
        />
      </el-select>
      <el-button
        size="small"
        :disabled="disabled || !resolvedProjectId"
        @click="openCreateConversation"
      >
        新建{{ conversationEntityLabel }}
      </el-button>
      <el-button
        type="primary"
        size="small"
        :disabled="disabled"
        @click="openCreateProject"
      >
        新建项目
      </el-button>
      <el-button text size="small" :disabled="disabled" @click="openManager">
        空间管理
      </el-button>
    </div>

    <!-- 新建/编辑项目：问答项目只有名称，面试项目额外包含岗位、公司、城市和 JD。 -->
    <SpaceProjectDialog
      v-model="projectDialogVisible"
      :mode="mode"
      :role-options="roleOptions"
      :project="editingProject"
      :submitting="submittingProject"
      @submit="handleSubmitProject"
    />

    <!-- 新建/重命名会话：与新建项目保持同一套弹窗表单交互。 -->
    <SpaceConversationDialog
      v-model="conversationDialogVisible"
      :mode="mode"
      :conversation="editingConversation"
      :default-name="conversationDefaultName"
      :submitting="submittingConversation"
      @submit="handleSubmitConversation"
    />

    <!-- 空间管理：只负责浏览和整理，新建统一走上面的弹窗。 -->
    <el-dialog
      v-model="managerVisible"
      :title="`${modeLabel}管理`"
      width="min(640px, 94vw)"
      append-to-body
    >
      <div v-if="projects.length" class="space-manager">
        <WorkspaceExplorer
          :mode="mode"
          :projects="projects"
          :active-project-id="activeProjectId"
          :active-conversation-id="activeConversationId"
          @activate-project="emit('activate-project', $event)"
          @edit-project="openEditProject"
          @toggle-pin-project="emit('toggle-pin-project', $event)"
          @delete-project="handleDeleteProject"
          @create-conversation="openConversationForProject"
          @activate-conversation="emit('activate-conversation', $event)"
          @rename-conversation="openRenameConversation"
          @toggle-pin-conversation="emit('toggle-pin-conversation', $event)"
          @delete-conversation="handleDeleteConversation"
        />
      </div>
      <div v-else class="space-manager-empty">
        <p>当前还没有{{ isInterviewMode ? "面试" : "问答" }}项目。</p>
        <el-button type="primary" @click="openCreateProjectFromManager">
          新建{{ isInterviewMode ? "面试" : "问答" }}项目
        </el-button>
      </div>
    </el-dialog>
  </section>
</template>

<script setup>
import { computed, ref } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import SpaceConversationDialog from "./SpaceConversationDialog.vue";
import SpaceProjectDialog from "./SpaceProjectDialog.vue";
import WorkspaceExplorer from "./WorkspaceExplorer.vue";

/**
 * 模式空间栏入参。
 * @property {string} mode 当前工作台模式：qa 或 interview，决定空间文案和表单字段
 * @property {Array} projects 只包含当前模式下的项目，项目归属在创建时固定
 * @property {Array} roleOptions 可选目标岗位（面试项目表单使用）
 * @property {string} activeProjectId 当前激活的项目 ID
 * @property {string} activeConversationId 当前激活的会话 ID
 * @property {string} loadingAction 当前加载动作
 * @property {boolean} isTyping 是否正在生成回复
 */
const props = defineProps({
  mode: { type: String, default: "qa" },
  projects: { type: Array, default: () => [] },
  roleOptions: { type: Array, default: () => [] },
  activeProjectId: { type: String, default: "" },
  activeConversationId: { type: String, default: "" },
  loadingAction: { type: String, default: "" },
  isTyping: { type: Boolean, default: false },
});

const emit = defineEmits([
  "create-project",
  "activate-project",
  "rename-project",
  "toggle-pin-project",
  "delete-project",
  "create-conversation",
  "activate-conversation",
  "rename-conversation",
  "toggle-pin-conversation",
  "delete-conversation",
]);

const managerVisible = ref(false);
const projectDialogVisible = ref(false);
const conversationDialogVisible = ref(false);
const editingProject = ref(null);
const editingConversation = ref(null);
const conversationTargetProjectId = ref("");
const conversationDefaultName = ref("");
const submittingProject = ref(false);
const submittingConversation = ref(false);

const isInterviewMode = computed(() => props.mode !== "qa");
const disabled = computed(() => props.isTyping || Boolean(props.loadingAction));
const modeLabel = computed(() =>
  isInterviewMode.value ? "模拟面试空间" : "技术问答空间",
);
const modeHint = computed(() =>
  isInterviewMode.value
    ? "面试项目与面试场次仅在模拟面试模式可见。"
    : "问答项目与会话仅在问答模式可见。",
);
// 面试模式下会话按“场次”呈现，问答模式保持“会话”叫法。
const conversationEntityLabel = computed(() =>
  isInterviewMode.value ? "面试场次" : "会话",
);
const conversationPlaceholder = computed(() =>
  isInterviewMode.value ? "选择面试场次" : "选择会话",
);
const activeProject = computed(
  () =>
    props.projects.find((project) => project.id === props.activeProjectId) ||
    null,
);
const activeConversations = computed(
  () => activeProject.value?.conversations || [],
);
// 激活 ID 短暂指向其它模式的数据时，下拉必须回退为空，否则会显示原始 ID。
const resolvedProjectId = computed(() =>
  activeProject.value ? props.activeProjectId : "",
);
const resolvedConversationId = computed(() =>
  activeConversations.value.some(
    (item) => item.id === props.activeConversationId,
  )
    ? props.activeConversationId
    : "",
);

// 选项异步更新时强制重建下拉，避免 Element Plus 把未匹配的 ID 当作显示文本。
const projectSelectKey = computed(
  () =>
    `project-${props.mode}-${props.activeProjectId}-${props.projects
      .map((item) => item.id)
      .join(",")}`,
);
const conversationSelectKey = computed(
  () =>
    `conversation-${props.activeConversationId}-${activeConversations.value
      .map((item) => `${item.id}:${conversationOptionLabel(item)}`)
      .join(",")}`,
);

/**
 * 生成面试场次状态文案，旧版后端没有状态字段时返回空字符串。
 * @param {Object} conversation 会话摘要
 * @returns {string} 未开始 / 进行中 / 已结束 · N 分
 */
const conversationStatusText = (conversation) => {
  if (conversation.interview_finished) {
    return `已结束 · ${Number(conversation.interview_score || 0)} 分`;
  }
  if (conversation.interview_started) return "进行中";
  return typeof conversation.interview_started === "boolean" ? "未开始" : "";
};

/**
 * 生成会话下拉文案：面试模式附带场次状态，问答模式只显示名称。
 * @param {Object} conversation 会话摘要
 * @returns {string} 下拉项与选中态文案
 */
const conversationOptionLabel = (conversation) => {
  const status = isInterviewMode.value
    ? conversationStatusText(conversation)
    : "";
  return status ? `${conversation.name} · ${status}` : conversation.name;
};

/**
 * 用序号生成可编辑的默认名称。
 * @param {string} projectId 会话所属项目 ID
 * @returns {string} 默认名称
 */
const buildConversationName = (projectId) => {
  const project = props.projects.find((item) => item.id === projectId);
  const nextIndex = (project?.conversations?.length || 0) + 1;
  return isInterviewMode.value ? `第 ${nextIndex} 场面试` : `会话 ${nextIndex}`;
};

/**
 * 打开新建项目弹窗。
 * @returns {void}
 */
const openCreateProject = () => {
  editingProject.value = null;
  projectDialogVisible.value = true;
};

/**
 * 打开编辑项目弹窗并回填已有信息；管理弹窗保持在下层，取消/保存后回到列表。
 * @param {Object} project 待编辑项目
 * @returns {void}
 */
const openEditProject = (project) => {
  editingProject.value = project;
  projectDialogVisible.value = true;
};

/**
 * 提交项目创建或编辑，成功后关闭弹窗并提示。
 * @param {Object} payload 项目名称、模式与岗位信息
 * @returns {void}
 */
const handleSubmitProject = (payload) => {
  if (submittingProject.value) return;
  submittingProject.value = true;
  const isEditing = Boolean(editingProject.value);
  const done = (success) => {
    submittingProject.value = false;
    if (!success) return;
    projectDialogVisible.value = false;
    ElMessage.success(isEditing ? "项目已更新。" : "项目已创建。");
  };
  if (isEditing) {
    emit("rename-project", editingProject.value.id, payload, done);
  } else {
    emit("create-project", payload, done);
  }
};

/**
 * 打开新建会话弹窗，默认挂到当前激活项目。
 * @returns {void}
 */
const openCreateConversation = () => {
  if (!resolvedProjectId.value) {
    ElMessage.warning(
      `请先新建或选择项目后再新建${conversationEntityLabel.value}。`,
    );
    return;
  }
  openConversationForProject(resolvedProjectId.value);
};

/**
 * 打开指定项目的会话创建弹窗；从管理弹窗进入时保持管理列表在下层。
 * @param {string} projectId 会话所属项目 ID
 * @returns {void}
 */
const openConversationForProject = (projectId) => {
  editingConversation.value = null;
  conversationTargetProjectId.value = projectId;
  conversationDefaultName.value = buildConversationName(projectId);
  conversationDialogVisible.value = true;
};

/**
 * 打开会话重命名弹窗并回填当前名称；管理弹窗保持在下层。
 * @param {Object} conversation 待重命名的会话
 * @returns {void}
 */
const openRenameConversation = (conversation) => {
  editingConversation.value = conversation;
  conversationTargetProjectId.value = "";
  conversationDefaultName.value = "";
  conversationDialogVisible.value = true;
};

/**
 * 提交会话创建或重命名，成功后关闭弹窗并提示。
 * @param {string} name 会话名称
 * @returns {void}
 */
const handleSubmitConversation = (name) => {
  if (submittingConversation.value) return;
  submittingConversation.value = true;
  const isEditing = Boolean(editingConversation.value);
  const done = (success) => {
    submittingConversation.value = false;
    if (!success) return;
    conversationDialogVisible.value = false;
    ElMessage.success(
      `${conversationEntityLabel.value}${isEditing ? "已重命名。" : "已创建。"}`,
    );
  };
  if (isEditing) {
    emit("rename-conversation", editingConversation.value.id, name, done);
  } else {
    emit("create-conversation", conversationTargetProjectId.value, name, done);
  }
};

/**
 * 打开空间管理弹窗。
 * @returns {void}
 */
const openManager = () => {
  managerVisible.value = true;
};

/**
 * 管理弹窗为空时直接转入新建项目弹窗。
 * @returns {void}
 */
const openCreateProjectFromManager = () => {
  managerVisible.value = false;
  openCreateProject();
};

/**
 * 删除项目前二次确认；确认框属于空间管理自身的交互，只把最终动作抛给上层。
 * @param {string} projectId 待删除项目 ID
 * @returns {Promise<void>}
 */
const handleDeleteProject = async (projectId) => {
  const scopeText = isInterviewMode.value
    ? "项目下的面试场次会一起移除"
    : "项目下的会话状态会一起移除";
  try {
    await ElMessageBox.confirm(
      `确认删除这个项目吗？${scopeText}。`,
      "删除项目",
      {
        confirmButtonText: "确认删除",
        cancelButtonText: "取消",
        type: "warning",
      },
    );
  } catch {
    return;
  }
  emit("delete-project", projectId);
};

/**
 * 删除会话/面试场次前二次确认，确认后把删除动作抛给上层执行。
 * @param {string} conversationId 待删除会话 ID
 * @returns {Promise<void>}
 */
const handleDeleteConversation = async (conversationId) => {
  try {
    await ElMessageBox.confirm(
      `确认删除这个${conversationEntityLabel.value}吗？该${conversationEntityLabel.value}下的问答和面试状态会一并移除。`,
      `删除${conversationEntityLabel.value}`,
      {
        confirmButtonText: "确认删除",
        cancelButtonText: "取消",
        type: "warning",
      },
    );
  } catch {
    return;
  }
  emit("delete-conversation", conversationId);
};

/**
 * 下拉切换项目，实际激活由父组件请求后端完成。
 * @param {string} projectId 目标项目 ID
 * @returns {void}
 */
const handleProjectChange = (projectId) => {
  if (projectId && projectId !== props.activeProjectId) {
    emit("activate-project", projectId);
  }
};

/**
 * 下拉切换会话，实际激活由父组件请求后端完成。
 * @param {string} conversationId 目标会话 ID
 * @returns {void}
 */
const handleConversationChange = (conversationId) => {
  if (conversationId && conversationId !== props.activeConversationId) {
    emit("activate-conversation", conversationId);
  }
};

defineExpose({ openManager, openCreateProject });
</script>
