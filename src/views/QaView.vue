<template>
  <!-- 问答主面板：上面是聊天内容，下面是固定输入区。 -->
  <div class="qa-workspace">
    <section class="conversation-shell">
      <!-- 当前模式没有可用项目/会话时，直接引导在本模式内新建。 -->
      <div v-if="!candidate?.project_id" class="qa-project-required">
        <ProjectRequiredCard
          variant="qa"
          :has-project="hasProject"
          @open-space="emit('open-space')"
        />
      </div>
      <!-- 空状态：没有历史消息时展示引导文案。 -->
      <WelcomePanel
        v-else-if="!history.length"
        :title="meta.empty_title || '欢迎使用问答模式'"
        :lines="meta.empty_description || []"
      />
      <!-- 有历史消息后展示聊天气泡列表。 -->
      <ChatHistory
        v-else
        :messages="history"
        :can-resume="canResume"
        :can-retry="canRetry"
        @resume-last="emit('resume-last')"
        @retry-last="emit('retry-last')"
      />
    </section>

    <!-- 输入区固定在底部，避免聊天内容很多时按钮被挤走。 -->
    <footer class="chat-input-shell">
      <div class="toolbar-row qa-input-toolbar">
        <button
          class="ghost-button compact-button"
          :disabled="isTyping || !history.length || Boolean(loadingAction)"
          @click="handleClearHistory"
        >
          {{ loadingAction === "qa-clear" ? "清空中..." : "清空问答历史" }}
        </button>
      </div>
      <ChatComposer
        :model-value="inputValue"
        :is-typing="isTyping"
        :busy="Boolean(loadingAction)"
        :input-blocked="!candidate?.project_id"
        :placeholder="composerPlaceholder"
        @update:modelValue="emit('update:inputValue', $event)"
        @send="emit('send')"
        @stop="emit('stop')"
      />
    </footer>
  </div>
</template>

<script setup>
import { ElMessageBox } from "element-plus";
import { computed } from "vue";
import ChatComposer from "../components/ChatComposer.vue";
import ChatHistory from "../components/ChatHistory.vue";
import ProjectRequiredCard from "../components/ProjectRequiredCard.vue";
import WelcomePanel from "../components/WelcomePanel.vue";

const props = defineProps({
  // 父组件传入的 candidate 状态，包含问答历史，也用来判断当前项目/会话是否存在。
  candidate: {
    type: Object,
    default: null,
  },
  meta: {
    type: Object,
    default: () => ({}),
  },
  inputValue: {
    type: String,
    default: "",
  },
  isTyping: {
    type: Boolean,
    default: false,
  },
  loadingAction: {
    type: String,
    default: "",
  },
  canResume: {
    type: Boolean,
    default: false,
  },
  canRetry: {
    type: Boolean,
    default: false,
  },
  // 当前模式是否已有项目：用于区分“先建项目”和“先建会话”两种空状态提示。
  hasProject: { type: Boolean, default: false },
});

// 聊天历史直接从 candidate 派生，父组件不再重复传一份。
const history = computed(() => props.candidate?.qa_history || []);

// 输入框占位文案按“有无项目/会话”区分，避免用户不知道下一步该做什么。
const composerPlaceholder = computed(() => {
  if (props.candidate?.project_id) return "请输入你想咨询的问题";
  return props.hasProject
    ? "请先选择或新建会话后再提问"
    : "请先新建问答项目后再提问";
});

// 这个组件本身不直接请求后端。
// 它更像纯视图层，所有接口请求和状态更新都在 composable 里统一处理。
const emit = defineEmits([
  "clear-history",
  "send",
  "update:inputValue",
  "stop",
  "resume-last",
  "retry-last",
  "open-space",
]);

// 清空问答历史前二次确认，避免误删。
const handleClearHistory = async () => {
  try {
    await ElMessageBox.confirm(
      "清空后当前会话的问答记录无法恢复，确定继续吗？",
      "清空问答历史",
      {
        confirmButtonText: "确认清空",
        cancelButtonText: "取消",
        type: "warning",
      },
    );
  } catch {
    return;
  }
  emit("clear-history");
};
</script>
