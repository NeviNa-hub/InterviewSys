<template>
  <!-- 问答主面板：上面是聊天内容，下面是固定输入区。 -->
  <div class="qa-workspace">
    <section class="conversation-shell">
      <!-- 没有任何项目时，先引导用户新建项目 -->
      <div
        v-if="showWelcome && !candidate?.project_id"
        class="qa-project-required"
      >
        <div class="project-required-card">
          <span class="setup-eyebrow">{{
            hasProject ? "请先新建会话" : "请先新建项目"
          }}</span>
          <h2>
            {{
              hasProject ? "在你的项目中新建一个会话" : "选择一个项目开始问答"
            }}
          </h2>
          <p v-if="hasProject">
            项目已经创建，但还没有会话。问答记录保存在会话中，请到左侧"项目空间"里为项目新建一个会话，然后回到这里提问。
          </p>
          <p v-else>
            问答记录会按项目归类保存。请从左侧侧栏先新建一个项目，然后回到这里提问。
          </p>
          <div class="project-required-tip">
            <template v-if="hasProject">
              <div class="tip-step">① 左侧"项目空间" → 找到你的项目</div>
              <div class="tip-step">② 点项目行右侧"+" → 新建会话</div>
              <div class="tip-step">③ 回到这里开始提问</div>
            </template>
            <template v-else>
              <div class="tip-step">① 左侧"项目空间" → 点"新建项目"</div>
              <div class="tip-step">② 填写项目岗位、公司等信息</div>
              <div class="tip-step">③ 回到这里开始提问</div>
            </template>
          </div>
        </div>
      </div>
      <!-- 空状态：没有历史消息时展示引导文案。 -->
      <WelcomePanel
        v-else-if="showWelcome && !history.length"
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
      <!-- 生成中时不额外占一行，而是把原来的发送按钮切换成“停止”。 -->
      <form
        class="chat-form"
        @submit.prevent="isTyping ? emit('stop') : emit('send')"
      >
        <!--
          :value + @input 是“单向传值 + 事件回传”的写法。
          这里不用 v-model，是因为 inputValue 来自父组件/Pinia，子组件只负责通知父组件更新。
        -->
        <input
          :value="inputValue"
          class="chat-input"
          :disabled="
            isTyping || Boolean(loadingAction) || !candidate?.project_id
          "
          :placeholder="
            candidate?.project_id
              ? '请输入你想咨询的问题'
              : hasProject
                ? '请先在侧栏新建会话后再提问'
                : '请先在侧栏新建一个项目后再提问'
          "
          @input="emit('update:inputValue', $event.target.value)"
        />
        <button
          :class="['send-button', isTyping ? 'stop-mode' : '']"
          :disabled="
            !isTyping && (Boolean(loadingAction) || !inputValue.trim())
          "
          type="submit"
        >
          {{ isTyping ? "停止" : "发送" }}
        </button>
      </form>
    </footer>
  </div>
</template>

<script setup>
import { ElMessageBox } from "element-plus";
import ChatHistory from "./ChatHistory.vue";
import WelcomePanel from "./WelcomePanel.vue";

defineProps({
  // 父组件传入的 candidate 状态，用来判断当前项目/会话是否存在。
  candidate: {
    type: Object,
    default: null,
  },
  // 父组件传入的聊天历史，格式通常是 [{ role: "user"|"assistant", content: "...", status: "done" }]。
  history: {
    type: Array,
    default: () => [],
  },
  meta: {
    type: Object,
    default: () => ({}),
  },
  showWelcome: {
    type: Boolean,
    default: false,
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
  // Agent 执行事件和引用证据目前主要用于面试模式，保留在问答组件中是为了后续扩展。
  agentEvents: { type: Array, default: () => [] },
  currentCitations: { type: Array, default: () => [] },
  // 是否已有项目空间：用于区分“先建项目”和“先建会话”两种空状态提示。
  hasProject: { type: Boolean, default: false },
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
