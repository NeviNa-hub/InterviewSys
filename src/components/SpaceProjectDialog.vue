<template>
  <el-dialog
    :model-value="modelValue"
    :title="title"
    width="min(560px, 94vw)"
    append-to-body
    destroy-on-close
    @update:model-value="emit('update:modelValue', $event)"
  >
    <el-form label-position="top" @submit.prevent>
      <el-form-item label="项目名称" required>
        <el-input
          v-model="form.name"
          maxlength="40"
          placeholder="例如：后端八股练习 / 阿里前端面试"
          @keyup.enter="submit"
        />
      </el-form-item>
      <template v-if="isInterviewMode">
        <el-form-item label="目标岗位">
          <el-select
            v-model="form.role_name"
            class="space-form-select"
            placeholder="暂不设置岗位"
            clearable
          >
            <el-option
              v-for="role in roleChoices"
              :key="role"
              :label="role"
              :value="role"
            />
          </el-select>
        </el-form-item>
        <div class="space-form-grid">
          <el-form-item label="目标公司">
            <el-input
              v-model="form.company"
              maxlength="40"
              placeholder="可选"
            />
          </el-form-item>
          <el-form-item label="工作城市">
            <el-input v-model="form.city" maxlength="40" placeholder="可选" />
          </el-form-item>
        </div>
        <el-form-item label="岗位 JD">
          <el-input
            v-model="form.jd_text"
            type="textarea"
            :rows="3"
            maxlength="4000"
            placeholder="可选，粘贴岗位职责与要求"
          />
        </el-form-item>
      </template>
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
 * 项目新建/编辑弹窗入参。
 * @property {boolean} modelValue 是否显示弹窗
 * @property {string} mode 当前工作台模式：qa 或 interview
 * @property {Array} roleOptions 可选目标岗位
 * @property {Object|null} project 待编辑的项目；为 null 时表示新建
 * @property {boolean} submitting 是否正在提交
 */
const props = defineProps({
  modelValue: { type: Boolean, default: false },
  mode: { type: String, default: "qa" },
  roleOptions: { type: Array, default: () => [] },
  project: { type: Object, default: null },
  submitting: { type: Boolean, default: false },
});

const emit = defineEmits(["update:modelValue", "submit"]);

const form = reactive({
  name: "",
  role_name: "",
  company: "",
  city: "",
  jd_text: "",
});

const isInterviewMode = computed(() => props.mode !== "qa");
const isEditing = computed(() => Boolean(props.project));
const title = computed(
  () => `${isEditing.value ? "编辑" : "新建"}${isInterviewMode.value ? "面试" : "问答"}项目`,
);

// 岗位候选包含正在编辑的岗位，避免历史自定义岗位在下拉里丢失。
const roleChoices = computed(() => [
  ...new Set(
    [form.role_name, ...props.roleOptions].filter(
      (role) => role && role !== "未设置岗位",
    ),
  ),
]);

// 每次打开弹窗时重置表单：新建默认选中第一个岗位，编辑则回填已有信息。
watch(
  () => props.modelValue,
  (visible) => {
    if (!visible) return;
    const project = props.project;
    form.name = project?.name || "";
    form.role_name = project
      ? project.role_name && project.role_name !== "未设置岗位"
        ? project.role_name
        : ""
      : isInterviewMode.value
        ? props.roleOptions[0] || ""
        : "";
    form.company = project?.company || "";
    form.city = project?.city || "";
    form.jd_text = project?.jd_text || "";
  },
);

const close = () => emit("update:modelValue", false);

/**
 * 校验并提交项目表单；问答模式不携带岗位相关字段。
 * @returns {void}
 */
const submit = () => {
  const name = form.name.trim();
  if (!name || props.submitting) return;
  emit("submit", {
    name,
    mode: props.mode,
    role_name: isInterviewMode.value ? form.role_name : "",
    company: isInterviewMode.value ? form.company.trim() : "",
    city: isInterviewMode.value ? form.city.trim() : "",
    jd_text: isInterviewMode.value ? form.jd_text.trim() : "",
  });
};
</script>
