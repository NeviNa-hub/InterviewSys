<template>
  <aside
    v-if="enabled"
    class="digital-interviewer"
    :class="[`state-${visualState}`]"
  >
    <div class="digital-header">
      <div>
        <strong>数字面试官</strong>
        <span>{{ statusText }}</span>
      </div>
      <button
        class="close-button"
        type="button"
        title="关闭数字人"
        aria-label="关闭数字人"
        @click="emit('update:enabled', false)"
      >
        ×
      </button>
    </div>

    <div class="digital-stage">
      <!-- 如果配置了 VITE_LIVE2D_URL，就嵌入 Live2D-web。
           例如把 Live2D-web 跑在 http://127.0.0.1:5174 后，设置 VITE_LIVE2D_URL=http://127.0.0.1:5174/。 -->
      <iframe
        v-if="live2dUrl"
        class="digital-live2d-frame"
        :class="{ loaded: live2dLoaded }"
        :src="live2dUrl"
        title="Live2D interviewer"
        @load="live2dLoaded = true"
      ></iframe>

      <!--
        轻量兜底形象：不依赖第三方库，保证主系统一定能跑。
        如果 Live2D 地址没配、服务没启动或 iframe 还没加载完成，就先显示这个形象，
        避免用户只听到声音却看不到“面试官画面”。
      -->
      <div v-if="!live2dUrl || !live2dLoaded" class="digital-avatar-figure">
        <div class="avatar-head">
          <span class="avatar-eye left"></span>
          <span class="avatar-eye right"></span>
          <span class="avatar-mouth"></span>
        </div>
        <div class="avatar-body"></div>
      </div>
    </div>

    <!-- 数字人模式下普通 assistant 气泡被隐藏，这里补一份文字稿，避免听不到播报时看不到题目。 -->
    <p v-if="latestText" class="digital-transcript">{{ latestText }}</p>

    <!-- 数字人模式隐藏了 assistant 气泡，继续生成/重试入口要在这里保留，否则中断后无法恢复。 -->
    <div
      v-if="canResume || canRetry"
      class="digital-actions digital-recovery-actions"
    >
      <button
        v-if="canResume"
        class="ghost-button compact-button"
        type="button"
        @click="emit('resume-last')"
      >
        继续生成
      </button>
      <button
        v-if="canRetry"
        class="ghost-button compact-button"
        type="button"
        @click="emit('retry-last')"
      >
        重试本轮回答
      </button>
    </div>

    <div class="digital-actions">
      <button
        class="ghost-button compact-button"
        type="button"
        :disabled="!speechSupported || !latestText.trim() || speaking"
        @click="toggleSpeech"
      >
        {{ isSpeaking ? "停止播报" : "播放语音" }}
      </button>
      <button
        :class="[
          'primary-button',
          'compact-button',
          recognizing ? 'stop-mode' : '',
        ]"
        type="button"
        :disabled="!recognitionSupported"
        @click="toggleRecognition"
      >
        {{ recognizing ? "停止录音" : "语音回答" }}
      </button>
    </div>

    <div class="digital-agent-status">
      <strong>{{ agentStageTitle }}</strong>
      <span>{{ agentStageDetail }}</span>
      <div v-if="interviewPlan.length" class="digital-plan-tags">
        <i
          v-for="item in interviewPlan.slice(0, 4)"
          :key="item.name || item.focus"
          >{{ item.name || "能力维度" }}</i
        >
      </div>
    </div>

    <p class="digital-tip">{{ helperText }}</p>
  </aside>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { MESSAGE_STATUS } from "../constants/app.js";

/**
 * 数字面试官组件入参。
 * @property {boolean} enabled 是否展示数字人面板
 * @property {boolean} speaking 面试官是否正在生成回复
 * @property {string} latestText 最新一条面试官消息文本
 * @property {string} latestStatus 最新一条面试官消息状态，用于避免自动播报未完成或被中断的回复
 * @property {boolean} canResume 最后一条面试官消息是否支持继续生成
 * @property {boolean} canRetry 最后一条面试官消息是否支持重试
 * @property {Array} agentEvents Agent 执行事件列表
 * @property {Array} interviewPlan 本轮面试能力维度计划
 */
const props = defineProps({
  enabled: { type: Boolean, default: false },
  speaking: { type: Boolean, default: false },
  latestText: { type: String, default: "" },
  latestStatus: { type: String, default: "" },
  canResume: { type: Boolean, default: false },
  canRetry: { type: Boolean, default: false },
  agentEvents: { type: Array, default: () => [] },
  interviewPlan: { type: Array, default: () => [] },
});

const emit = defineEmits([
  "update:enabled",
  "voice-input",
  "resume-last",
  "retry-last",
]);

/*
 * 数字面试官组件学习重点
 * ---------------------------------------------------------------------------
 * 这个组件只增强前端交互，不改变后端 Agent 流程。
 * - latestText：后端返回的最新面试官文本。
 * - speakLatest：调用浏览器 SpeechSynthesis 播放语音。
 * - toggleRecognition：调用浏览器 SpeechRecognition 把用户语音转成文字。
 * - voice-input：把识别出的文字 emit 给父组件，再走原来的面试发送接口。
 *
 * 也就是说，文字输入和语音输入最后都会变成同一个 interviewInput。
 */
const live2dUrl =
  (typeof import.meta !== "undefined" && import.meta.env?.VITE_LIVE2D_URL) ||
  "";
const recognizing = ref(false);
const isSpeaking = ref(false);
const lastSpokenText = ref("");
const live2dLoaded = ref(false);
let recognition = null;
// cancel 会异步触发旧 utterance 的 onend，用令牌忽略过期回调。
let speechToken = 0;

const speechSupported = computed(
  () => typeof window !== "undefined" && "speechSynthesis" in window,
);
const recognitionSupported = computed(
  () =>
    typeof window !== "undefined" &&
    Boolean(window.SpeechRecognition || window.webkitSpeechRecognition),
);
// computed 适合表达“由其他状态推导出来的状态”。
// visualState 不需要单独存，因为它完全由 recognizing/speaking 推导出来。
const visualState = computed(() => {
  if (recognizing.value) return "listening";
  if (isSpeaking.value) return "speaking";
  return "idle";
});
const statusText = computed(() => {
  if (recognizing.value) return "正在聆听你的回答";
  if (isSpeaking.value) return "正在播报问题";
  if (props.speaking) return "正在组织问题";
  return "待机中";
});
const helperText = computed(() => {
  if (!recognitionSupported.value)
    return "当前浏览器不支持语音识别，可以继续使用文字输入。";
  if (!speechSupported.value)
    return "当前浏览器不支持语音播报，可以继续使用文字输入。";
  return "支持语音播报和语音回答，结果会自动填入回答框。";
});
const latestAgentEvent = computed(() =>
  [...props.agentEvents]
    .reverse()
    .find((event) => event?.content || event?.node),
);
const agentStageTitle = computed(() => {
  if (recognizing.value) return "候选人语音输入中";
  if (isSpeaking.value) return "面试官正在播报问题";
  if (props.speaking) return "面试官正在组织问题";
  return "Agent 面试流程待命";
});
const agentStageDetail = computed(() => {
  const event = latestAgentEvent.value;
  if (event?.content) return event.content;
  if (event?.node) return `当前节点：${event.node}`;
  if (props.interviewPlan.length)
    return `已加载 ${props.interviewPlan.length} 个能力维度的面试计划`;
  return "开启后会展示分析简历、规划题目、检索知识、评估回答等状态。";
});

function speakLatest() {
  // SpeechSynthesis 是浏览器内置语音合成能力，不需要额外后端服务。
  // 不同浏览器支持情况不同，所以按钮会根据 speechSupported 禁用。
  const text = props.latestText.trim();
  if (!speechSupported.value || !text) return;
  const synth = window.speechSynthesis;
  const token = ++speechToken;
  synth.cancel();
  const utterance = new SpeechSynthesisUtterance(
    text.replace(/\s+/g, " ").slice(0, 260),
  );
  utterance.lang = "zh-CN";
  // rate 控制语速。1 是默认语速，这里略微调快，让面试官反馈更利落。
  utterance.rate = 1.22;
  utterance.pitch = 1;
  utterance.onstart = () => {
    if (token === speechToken) isSpeaking.value = true;
  };
  utterance.onend = () => {
    if (token === speechToken) isSpeaking.value = false;
  };
  utterance.onerror = () => {
    if (token === speechToken) isSpeaking.value = false;
  };
  lastSpokenText.value = props.latestText;
  synth.speak(utterance);
}

// 停止正在进行的播报。面试中断、结束或重新开始时都会复用这里。
function stopSpeaking() {
  speechToken += 1;
  if (speechSupported.value) {
    window.speechSynthesis.cancel();
  }
  isSpeaking.value = false;
}

// 按钮在“播放语音”和“停止播报”之间切换，方便用户随时打断较长的播报。
function toggleSpeech() {
  if (isSpeaking.value) {
    stopSpeaking();
    return;
  }
  speakLatest();
}

function buildRecognition() {
  // SpeechRecognition / webkitSpeechRecognition 是浏览器语音识别 API。
  // Chrome 系浏览器支持较好，部分浏览器可能不可用，因此要做能力检测。
  if (!recognitionSupported.value) return null;
  const Recognition =
    window.SpeechRecognition || window.webkitSpeechRecognition;
  const instance = new Recognition();
  instance.lang = "zh-CN";
  instance.interimResults = false;
  instance.continuous = false;
  instance.onresult = (event) => {
    // 识别结果可能包含多段，这里合并成一段文本交给父组件。
    const transcript = Array.from(event.results || [])
      .map((result) => result?.[0]?.transcript || "")
      .join("")
      .trim();
    if (transcript) emit("voice-input", transcript);
  };
  instance.onend = () => {
    recognizing.value = false;
  };
  instance.onerror = () => {
    recognizing.value = false;
  };
  return instance;
}

function toggleRecognition() {
  // 语音按钮的两种状态：
  // - 未录音：创建 recognition 并 start
  // - 录音中：stop，等待 onend 把 recognizing 设回 false
  if (!recognitionSupported.value) return;
  if (recognizing.value) {
    recognizing.value = false;
    try {
      recognition?.stop();
    } catch {
      // 录音已经结束时再次 stop 可能抛错，忽略即可。
    }
    return;
  }
  recognition = buildRecognition();
  if (!recognition) return;
  recognizing.value = true;
  try {
    recognition.start();
  } catch {
    // 麦克风权限被拒绝或浏览器拒绝重复启动时，回到未录音状态。
    recognizing.value = false;
  }
}

watch(
  () => props.speaking,
  (typing) => {
    // 用户提交回答或重试时，先打断上一轮尚未读完的播报。
    if (typing) stopSpeaking();
  },
);

watch(
  () => [props.latestText, props.speaking, props.latestStatus],
  ([text, typing]) => {
    // 只自动播报完整生成的面试官回复：
    // 生成中不播报，被用户手动停止或出错的中断回复也不播报。
    if (!props.enabled || typing || !text || text === lastSpokenText.value)
      return;
    if (
      [MESSAGE_STATUS.GENERATING, MESSAGE_STATUS.INTERRUPTED].includes(
        props.latestStatus,
      )
    )
      return;
    speakLatest();
  },
);

onBeforeUnmount(() => {
  // 先停播报，再回收录音，避免 stop 抛错时漏掉语音中断。
  stopSpeaking();
  try {
    recognition?.stop?.();
  } catch {
    // 录音已经结束时再次 stop 可能抛错，忽略即可。
  }
});
</script>
