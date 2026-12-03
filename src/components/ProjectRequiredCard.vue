<template>
  <!-- 空项目/空会话引导卡：问答与面试共用，只按模式替换名词文案。 -->
  <div class="project-required-card">
    <span class="project-required-icon" aria-hidden="true">
      <component :is="icon" />
    </span>
    <span class="project-required-eyebrow">{{ copy.eyebrow }}</span>
    <h2>{{ copy.title }}</h2>
    <p>{{ copy.description }}</p>
    <el-button
      class="project-required-action"
      type="primary"
      @click="emit('open-space')"
    >
      {{ copy.action }}
    </el-button>
  </div>
</template>

<script setup>
import { computed } from "vue";
import { ChatDotRound, VideoCamera } from "@element-plus/icons-vue";

/**
 * 空状态引导卡入参。
 * @property {string} variant 业务类型：qa 问答模式 / interview 模拟面试模式
 * @property {boolean} hasProject 当前模式是否已有项目（区分“先建项目”还是“先选会话”）
 */
const props = defineProps({
  variant: { type: String, default: "qa" },
  hasProject: { type: Boolean, default: false },
});

const emit = defineEmits(["open-space"]);

// 两种模式的空状态结构一致，只在名词、图标和存储内容上不同。
const COPY = {
  qa: {
    withProject: {
      eyebrow: "还没有可用会话",
      title: "在顶部选择或新建一个会话",
      description: "问答记录保存在会话里，选择已有会话或新建会话即可继续。",
      action: "打开问答空间管理",
    },
    withoutProject: {
      eyebrow: "还没有问答项目",
      title: "新建一个问答项目开始提问",
      description: "问答项目只在问答模式可见，新建项目会自动创建一个默认会话。",
      action: "新建问答项目",
    },
  },
  interview: {
    withProject: {
      eyebrow: "还没有可用面试场次",
      title: "在顶部选择或新建一个面试场次",
      description:
        "面试状态和简历保存在场次里，选择已有场次或新建场次即可继续。",
      action: "打开面试空间管理",
    },
    withoutProject: {
      eyebrow: "还没有面试项目",
      title: "新建一个面试项目开始模拟面试",
      description:
        "面试项目只在模拟面试模式可见，新建项目会自动创建一个默认场次。",
      action: "新建面试项目",
    },
  },
};

const copy = computed(() => {
  const modeCopy = props.variant === "interview" ? COPY.interview : COPY.qa;
  return props.hasProject ? modeCopy.withProject : modeCopy.withoutProject;
});

const icon = computed(() =>
  props.variant === "interview" ? VideoCamera : ChatDotRound,
);
</script>
