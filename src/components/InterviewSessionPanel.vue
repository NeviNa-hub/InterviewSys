<template>
  <!-- 面试会话流程：会话栏、对话舞台、结算卡片与报告/计划弹窗。 -->
  <section class="interview-session-bar">
    <div class="interview-session-meta">
      <span class="session-chip role">岗位：{{ currentRoleLabel }}</span>
      <span class="session-chip resume">
        {{ hasResume ? "简历：已上传" : "简历：未上传" }}
      </span>
      <span v-if="interviewPlan.length" class="session-chip plan">
        计划：{{ interviewPlan.length }} 个维度
      </span>
      <span v-if="configuredQuestionCount" class="session-chip plan">
        题量：{{ configuredQuestionCount }} 题
      </span>
      <span
        v-if="candidate && candidate.interview_score"
        class="session-chip score"
      >
        得分：{{ candidate.interview_score }} / 100
      </span>
    </div>

    <div class="interview-session-actions">
      <!-- 从项目空间打开面试记录时是查看态，不提供数字面试官和重新配置。 -->
      <label v-if="!sessionPreview" class="digital-session-toggle">
        <input
          :checked="digitalEnabled"
          type="checkbox"
          @change="emit('update:digitalEnabled', $event.target.checked)"
        />
        <span>数字面试官</span>
      </label>
      <button
        v-if="!sessionPreview"
        class="text-button"
        :disabled="Boolean(loadingAction) || isTyping"
        @click="emit('edit-setup')"
      >
        重新配置
      </button>
      <button
        v-if="candidate && !candidate.interview_finished"
        class="ghost-button interview-end-button"
        :disabled="Boolean(loadingAction) || isTyping"
        @click="handleEndInterview"
      >
        {{ loadingAction === "interview-end" ? "结束中..." : "结束本次面试" }}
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
      :class="['interview-live-layout', digitalEnabled ? 'with-digital' : '']"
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
            :enabled="digitalEnabled"
            class="digital-interviewer-row"
            :speaking="isTyping"
            :latest-text="latestAssistantText"
            :latest-status="latestAssistantStatus"
            :can-resume="canResume"
            :can-retry="canRetry"
            :agent-events="agentEvents"
            :interview-plan="interviewPlan"
            @update:enabled="emit('update:digitalEnabled', $event)"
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
              @click="emit('open-history', candidate.latest_report_record_id)"
            >
              查看历史面试
            </button>
            <a
              v-if="candidate.interview_report_file"
              class="text-button report-download-link"
              :href="interviewReportDownloadUrl()"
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
        <div v-if="candidate.interview_report_file" class="report-file-meta">
          <div>报告文件：{{ reportFileName }}</div>
        </div>
      </section>
    </div>

    <footer v-else class="chat-input-shell interview-input-shell">
      <ChatComposer
        :model-value="inputValue"
        :is-typing="isTyping"
        :busy="Boolean(loadingAction)"
        :input-blocked="composerBlocked"
        :send-blocked="composerBlocked"
        placeholder="请输入你的回答"
        @update:modelValue="emit('update:inputValue', $event)"
        @send="emit('send')"
        @stop="emit('stop')"
      />
    </footer>
  </section>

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
        :href="interviewReportDownloadUrl()"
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
</template>

<script setup>
import { ElMessageBox } from "element-plus";
import { Close, View } from "@element-plus/icons-vue";
import { computed, ref, watch } from "vue";
import { interviewReportDownloadUrl } from "../apis/index.js";
import AgentExecutionPanel from "./AgentExecutionPanel.vue";
import ChatComposer from "./ChatComposer.vue";
import ChatHistory from "./ChatHistory.vue";
import DigitalInterviewer from "./DigitalInterviewer.vue";
import WelcomePanel from "./WelcomePanel.vue";

/**
 * 面试会话面板入参。
 * @property {Object|null} candidate 当前会话候选人状态
 * @property {Object} meta 面试模式页面文案
 * @property {string} inputValue 面试回答输入内容
 * @property {boolean} isTyping 面试官是否正在生成回复
 * @property {string} loadingAction 当前加载动作
 * @property {boolean} canResume 最后一条回复是否可继续生成
 * @property {boolean} canRetry 最后一条回复是否可重试
 * @property {boolean} sessionPreview 是否直接展示进行中的面试会话（已结束场次走归档展示）
 * @property {Array} agentEvents Agent 执行事件
 * @property {Array} currentCitations 本轮引用证据
 * @property {boolean} digitalEnabled 是否开启数字面试官（与配置页共用）
 * @property {string} selectedRole 当前选中的目标岗位
 * @property {Object|null} resumeFile 待上传的简历文件
 */
const props = defineProps({
  candidate: { type: Object, default: null },
  meta: { type: Object, default: () => ({}) },
  inputValue: { type: String, default: "" },
  isTyping: { type: Boolean, default: false },
  loadingAction: { type: String, default: "" },
  canResume: { type: Boolean, default: false },
  canRetry: { type: Boolean, default: false },
  sessionPreview: { type: Boolean, default: false },
  agentEvents: { type: Array, default: () => [] },
  currentCitations: { type: Array, default: () => [] },
  digitalEnabled: { type: Boolean, default: false },
  selectedRole: { type: String, default: "" },
  resumeFile: { type: [Object, null], default: null },
});

const emit = defineEmits([
  "update:digitalEnabled",
  "end-interview",
  "generate-report",
  "send",
  "update:inputValue",
  "stop",
  "resume-last",
  "retry-last",
  "open-history",
  "edit-setup",
]);

const showReportDialog = ref(false);
const showPlanDialog = ref(false);

// 面试对话和空状态都由 candidate 派生，父组件不再重复传一份。
const history = computed(() => props.candidate?.interview_history || []);
const showWelcome = computed(
  () => !history.value.length && !props.candidate?.interview_started,
);
const hasArchivedRecord = computed(() =>
  Boolean(props.candidate?.latest_report_record_id),
);
const hasResume = computed(() =>
  Boolean(
    props.resumeFile ||
    props.candidate?.resume_filename ||
    props.candidate?.resume_text,
  ),
);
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
const latestAssistantMessage = computed(() =>
  [...history.value]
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
  if (!props.digitalEnabled) {
    return history.value;
  }
  // 数字人模式下隐藏 assistant 气泡，避免“数字人 + AI 文本气泡”重复出现。
  return history.value.filter((message) => message.role !== "assistant");
});
const composerBlocked = computed(
  () => !props.candidate || !props.candidate.interview_started,
);

watch(
  () => props.candidate?.interview_report,
  (reportText) => {
    if (!reportText) {
      showReportDialog.value = false;
    }
  },
);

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

/**
 * 数字面试官的语音转写直接写入回答输入框。
 * @param {string} transcript 语音转写文本
 * @returns {void}
 */
const handleVoiceInput = (transcript) => {
  emit("update:inputValue", transcript);
};
</script>

<style scoped>
.archive-note {
  margin-left: 10px;
  padding: 2px 8px;
  border-radius: 999px;
  background: #fdf6e7;
  color: #8a6a2f;
  font-size: 0.72rem;
}
</style>
