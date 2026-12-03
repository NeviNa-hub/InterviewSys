<template>
  <div v-if="users.length" class="platform-table-wrap">
    <table class="platform-table">
      <thead>
        <tr>
          <th>用户</th>
          <th>账号</th>
          <th>角色</th>
          <th>组织</th>
          <th v-if="editable">操作</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="user in users" :key="user.id">
          <td>{{ user.display_name || "-" }}</td>
          <td>{{ user.email || "-" }}</td>
          <td>{{ roleLabel(user.role) }}</td>
          <td>{{ organizationName(user.organization_id) }}</td>
          <td v-if="editable">
            <div class="inline-control-row">
              <select v-model="roleDrafts[user.id]" class="compact-select">
                <option value="candidate">候选人</option>
                <option value="interviewer">企业面试官</option>
                <option value="admin">平台管理员</option>
              </select>
              <select
                v-model="organizationDrafts[user.id]"
                class="compact-select"
              >
                <option value="">无组织</option>
                <option
                  v-for="organization in organizations"
                  :key="organization.id"
                  :value="organization.id"
                >
                  {{ organization.name }}
                </option>
              </select>
              <button class="text-button" @click="handleSave(user)">
                保存
              </button>
            </div>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
  <div v-else class="platform-empty">暂无用户数据。</div>
</template>

<script setup>
import { reactive, watch } from "vue";
import { roleLabel } from "../utils/platform.js";

/**
 * 用户权限表格入参。
 * @property {Array} users 用户列表
 * @property {Array} organizations 组织列表
 * @property {boolean} editable 是否允许调整角色与组织（仅管理员）
 */
const props = defineProps({
  users: { type: Array, default: () => [] },
  organizations: { type: Array, default: () => [] },
  editable: { type: Boolean, default: false },
});

const emit = defineEmits(["save-role"]);

// 角色/组织草稿在表格内部维护，父级只接收最终保存动作。
const roleDrafts = reactive({});
const organizationDrafts = reactive({});

watch(
  () => props.users,
  (users) => {
    users.forEach((user) => {
      roleDrafts[user.id] = user.role;
      organizationDrafts[user.id] = user.organization_id || "";
    });
  },
  { deep: true, immediate: true },
);

/**
 * 查询组织名称，未绑定组织时返回占位文案。
 * @param {string} id 组织 ID
 * @returns {string} 组织名称
 */
const organizationName = (id) =>
  props.organizations.find((item) => item.id === id)?.name || "未绑定";

/**
 * 把用户和当前草稿一起抛给父级，由父级确认后执行角色调整。
 * @param {Object} user 用户
 * @returns {void}
 */
const handleSave = (user) => {
  emit("save-role", {
    user,
    role: roleDrafts[user.id],
    organizationId: organizationDrafts[user.id],
  });
};
</script>
