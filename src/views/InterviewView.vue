<template>
  <section
    class="interview-page-shell"
    :class="{ 'is-configuring': showSetupPanel }"
  >
    <!-- 配置流程：选择岗位、简历和主题后开始新一轮面试。 -->
    <InterviewSetupPanel
      v-if="showSetupPanel"
      v-model:digitalEnabled="digitalEnabled"
      :candidate="candidate"
      :role-options="roleOptions"
      :selected-role="selectedRole"
      :theme-mode="themeMode"
      :resume-file="resumeFile"
      :loading-action="loadingAction"
      :is-typing="isTyping"
      :has-project="hasProject"
      @update:selectedRole="emit('update:selectedRole', $event)"
      @update:themeMode="emit('update:themeMode', $event)"
      @resume-file-change="emit('resume-file-change', $event)"
      @clear-resume="emit('clear-resume', $event)"
      @start-interview="emit('start-interview', $event)"
      @cancel="handleSetupCancel"
      @open-space="emit('open-space')"
      @open-history="emit('open-history', $event)"
    />

    <!-- 会话流程：面试对话、数字面试官、结算卡片与报告弹窗。 -->
    <InterviewSessionPanel
      v-else
      v-model:digitalEnabled="digitalEnabled"
      :candidate="candidate"
      :meta="meta"
      :input-value="inputValue"
      :is-typing="isTyping"
      :loading-action="loadingAction"
      :can-resume="canResume"
      :can-retry="canRetry"
      :session-preview="sessionPreview"
      :agent-events="agentEvents"
      :current-citations="currentCitations"
      :selected-role="selectedRole"
      :resume-file="resumeFile"
      @end-interview="emit('end-interview')"
      @generate-report="emit('generate-report')"
      @send="emit('send')"
      @update:inputValue="emit('update:inputValue', $event)"
      @stop="emit('stop')"
      @resume-last="emit('resume-last')"
      @retry-last="emit('retry-last')"
      @open-history="emit('open-history', $event)"
      @edit-setup="showSetupPanel = true"
    />
  </section>
</template>

<script setup>
import { computed, ref, watch } from "vue";
import InterviewSessionPanel from "../components/InterviewSessionPanel.vue";
import InterviewSetupPanel from "../components/InterviewSetupPanel.vue";
import { THEME_MODES } from "../constants/app.js";

/**
 * 模拟面试页面入参。
 * @property {Object|null} candidate 当前会话候选人状态
 * @property {Array} roleOptions 可选目标岗位
 * @property {string} selectedRole 当前选中的目标岗位
 * @property {string} themeMode 当前主题模式
 * @property {Object|null} resumeFile 待上传的简历文件
 * @property {Object} meta 面试模式页面文案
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
  meta: { type: Object, default: () => ({}) },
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
const showSetupPanel = ref(!props.sessionPreview);
// 数字面试官开关在配置页与会话页之间共用，因此状态放在页面层。
const digitalEnabled = ref(false);

const hasActiveInterview = computed(() =>
  Boolean(
    props.candidate?.interview_started && !props.candidate?.interview_finished,
  ),
);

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

// 配置页“取消/返回当前面试”：有进行中的面试时回到会话，否则离开面试页。
const handleSetupCancel = () => {
  if (hasActiveInterview.value) {
    showSetupPanel.value = false;
    return;
  }
  emit("cancel-setup");
};
</script>

<style scoped>
.interview-page-shell.is-configuring {
  flex: 1 1 auto;
  min-height: 0;
  height: auto;
  overflow-y: auto;
}
</style>
