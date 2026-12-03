<template>
  <el-dialog
    :model-value="modelValue"
    :title="title"
    width="min(440px, 94vw)"
    append-to-body
    destroy-on-close
    @update:model-value="emit('update:modelValue', $event)"
  >
    <el-form label-position="top" @submit.prevent>
      <el-form-item :label="`${entityLabel}名称`" required>
        <el-input
          v-model="form.name"
          maxlength="30"
          :placeholder="placeholder"
          @keyup.enter="submit"
        />
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="close">取消</el-button>
      <el-button
        type="primary"
        :loading="submitting"
        :disabled="!form.name.trim()"
        @click="submit"
      >
        {{ isEditing ? "保存" : "创建" }}
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup>
import { computed, reactive, watch } from "vue";

/**
 * 会话/面试场次新建与重命名弹窗入参。
 * @property {boolean} modelValue 是否显示弹窗
 * @property {string} mode 当前工作台模式：qa 或 interview
 * @property {Object|null} conversation 待重命名的会话；为 null 时表示新建
 * @property {string} defaultName 新建时的默认名称
 * @property {boolean} submitting 是否正在提交
 */
const props = defineProps({
  modelValue: { type: Boolean, default: false },
  mode: { type: String, default: "qa" },
  conversation: { type: Object, default: null },
  defaultName: { type: String, default: "" },
  submitting: { type: Boolean, default: false },
});

const emit = defineEmits(["update:modelValue", "submit"]);

const form = reactive({ name: "" });

const isInterviewMode = computed(() => props.mode !== "qa");
const isEditing = computed(() => Boolean(props.conversation));
// 面试模式下会话按“场次”呈现，问答模式保持“会话”叫法。
const entityLabel = computed(() =>
  isInterviewMode.value ? "面试场次" : "会话",
);
const title = computed(
  () => `${isEditing.value ? "重命名" : "新建"}${entityLabel.value}`,
);
const placeholder = computed(() =>
  isInterviewMode.value
    ? "例如：一面复盘 / 模拟终面"
    : "例如：一面复盘 / Redis 专题",
);

// 每次打开弹窗时回填名称：重命名用原名称，新建用父级给的默认名称。
watch(
  () => props.modelValue,
  (visible) => {
    if (!visible) return;
    form.name = props.conversation?.name || props.defaultName || "";
  },
);

const close = () => emit("update:modelValue", false);

/**
 * 校验并提交名称，创建还是重命名由父级根据 conversation 判断。
 * @returns {void}
 */
const submit = () => {
  const name = form.name.trim();
  if (!name || props.submitting) return;
  emit("submit", name);
};
</script>
