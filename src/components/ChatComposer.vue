<template>
  <!-- 聊天输入条：问答与面试共用，生成中把发送按钮切换成“停止”。 -->
  <form class="chat-form" @submit.prevent="handleSubmit">
    <input
      :value="modelValue"
      class="chat-input"
      :disabled="inputDisabled"
      :placeholder="placeholder"
      @input="emit('update:modelValue', $event.target.value)"
    />
    <button
      :class="['send-button', isTyping ? 'stop-mode' : '']"
      type="submit"
      :disabled="sendDisabled"
    >
      {{ isTyping ? "停止" : "发送" }}
    </button>
  </form>
</template>

<script setup>
import { computed } from "vue";

/**
 * 聊天输入条入参。
 * @property {string} modelValue 输入内容
 * @property {boolean} isTyping 是否正在生成回复（决定按钮是“发送”还是“停止”）
 * @property {boolean} busy 是否有其他加载动作（如切换会话、清空历史）
 * @property {boolean} inputBlocked 输入框是否额外不可用（如未选会话、面试未开始）
 * @property {boolean} sendBlocked 是否额外禁止发送（即使输入内容不为空）
 * @property {string} placeholder 输入框占位文案
 */
const props = defineProps({
  modelValue: { type: String, default: "" },
  isTyping: { type: Boolean, default: false },
  busy: { type: Boolean, default: false },
  inputBlocked: { type: Boolean, default: false },
  sendBlocked: { type: Boolean, default: false },
  placeholder: { type: String, default: "" },
});

const emit = defineEmits(["update:modelValue", "send", "stop"]);

const inputDisabled = computed(
  () => props.isTyping || props.busy || props.inputBlocked,
);

// 生成中允许点击“停止”；其余时候需要内容非空且未被禁止发送。
const sendDisabled = computed(
  () =>
    !props.isTyping &&
    (props.busy || props.sendBlocked || !props.modelValue.trim()),
);

/**
 * 提交表单：生成中触发停止，否则触发发送。
 * @returns {void}
 */
const handleSubmit = () => {
  emit(props.isTyping ? "stop" : "send");
};
</script>
