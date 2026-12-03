<template>
  <!-- 项目/会话树组件：负责展示项目空间、会话列表、创建/重命名/删除等操作入口。 -->
  <div class="workspace-section">
    <form
      v-if="showProjectForm"
      class="workspace-inline-form"
      @submit.prevent="submitProject"
    >
      <!-- v-model.trim 做双向绑定，并自动去掉文本首尾空格。 -->
      <input
        v-model.trim="projectName"
        class="text-input"
        aria-label="项目名称"
        placeholder="项目名称，例如：阿里前端面试"
      />
      <select v-model="projectRole" class="text-input" aria-label="目标岗位">
        <option value="">暂不设置岗位</option>
        <option v-for="role in roleChoices" :key="role" :value="role">
          {{ role }}
        </option>
      </select>
      <div class="workspace-project-form-grid">
        <input
          v-model.trim="projectCompany"
          class="text-input"
          aria-label="目标公司"
          placeholder="目标公司（可选）"
        />
        <input
          v-model.trim="projectCity"
          class="text-input"
          aria-label="工作城市"
          placeholder="工作城市（可选）"
        />
      </div>
      <textarea
        v-model.trim="projectJd"
        class="text-input workspace-jd-input"
        rows="3"
        aria-label="岗位 JD"
        placeholder="岗位 JD / 职责要求（可选）"
      />
      <div class="workspace-inline-actions">
        <button
          class="ghost-button compact-button"
          type="button"
          @click="cancelProjectCreate"
        >
          取消
        </button>
        <button
          class="primary-button compact-button"
          type="submit"
          :disabled="!projectName"
        >
          新建项目
        </button>
      </div>
    </form>

    <!-- 有项目后，按项目 -> 会话的树形结构展示。 -->
    <div class="workspace-tree">
      <div v-if="!visibleProjects.length" class="mini-empty-card">
        暂无项目空间，新建项目后即可开始会话。
      </div>
      <article
        v-for="project in visibleProjects"
        :key="project.id"
        :class="[
          'workspace-project-card',
          activeProjectId === project.id ? 'active' : '',
          hoveredProjectId === project.id ? 'hovering' : '',
        ]"
        @mouseenter="hoveredProjectId = project.id"
        @mouseleave="hoveredProjectId = ''"
      >
        <div class="workspace-item-row">
          <!-- 项目折叠按钮：展开时向下箭头，收起时向右箭头。 -->
          <button
            class="workspace-project-toggle"
            type="button"
            :aria-label="isProjectOpen(project) ? '收起项目' : '展开项目'"
            :aria-expanded="isProjectOpen(project)"
            @click="toggleProjectOpen(project)"
          >
            <component :is="isProjectOpen(project) ? ArrowDown : ArrowRight" />
          </button>
          <button
            class="workspace-item-main"
            type="button"
            :title="buildProjectTitle(project)"
            @click="handleProjectSelect(project)"
          >
            <strong class="wp-name">{{ project.name }}</strong>
            <template
              v-if="project.role_name && project.role_name !== '未设置岗位'"
            >
              <span class="wp-meta wp-role">{{ project.role_name }}</span>
            </template>
            <span
              :class="[
                'wp-meta',
                'wp-score',
                project.latest_score == null ? 'is-empty' : '',
              ]"
            >
              {{
                project.latest_score == null
                  ? "暂无得分"
                  : `${project.latest_score} 分`
              }}
            </span>
          </button>
          <!-- 项目工具栏：只在悬停或正在新建会话时显示，避免侧边栏过挤。 -->
          <div class="project-action-cluster">
            <button
              class="icon-tool-button"
              :title="
                showConversationFormFor === project.id
                  ? '收起新建会话'
                  : '新建会话'
              "
              @click="toggleConversationForm(project.id)"
            >
              <Plus />
            </button>
            <button
              class="icon-tool-button"
              :title="project.pinned ? '取消置顶项目' : '置顶项目'"
              @click="emit('toggle-pin-project', project.id)"
            >
              <StarFilled v-if="project.pinned" /><Star v-else />
            </button>
            <button
              class="icon-tool-button"
              title="编辑项目"
              aria-label="编辑项目"
              @click="beginEditProject(project)"
            >
              <EditPen />
            </button>
            <button
              class="icon-tool-button danger"
              :title="
                visibleProjects.length <= 1
                  ? '至少需要保留一个项目'
                  : '删除项目'
              "
              aria-label="删除项目"
              :disabled="visibleProjects.length <= 1"
              @click="emit('delete-project', project.id)"
            >
              <Delete />
            </button>
          </div>
        </div>

        <form
          v-if="editingProjectId === project.id"
          class="workspace-inline-form compact"
          @submit.prevent="submitProjectRename(project.id)"
        >
          <input
            v-model.trim="editingProjectName"
            class="text-input"
            aria-label="项目名称"
            placeholder="输入项目名称"
          />
          <select
            v-model="editingProjectRole"
            class="text-input"
            aria-label="目标岗位"
          >
            <option value="">暂不设置岗位</option>
            <option v-for="role in roleChoices" :key="role" :value="role">
              {{ role }}
            </option>
          </select>
          <div class="workspace-project-form-grid">
            <input
              v-model.trim="editingProjectCompany"
              class="text-input"
              aria-label="目标公司"
              placeholder="目标公司（可选）"
            />
            <input
              v-model.trim="editingProjectCity"
              class="text-input"
              aria-label="工作城市"
              placeholder="工作城市（可选）"
            />
          </div>
          <textarea
            v-model.trim="editingProjectJd"
            class="text-input workspace-jd-input"
            rows="3"
            aria-label="岗位 JD"
            placeholder="岗位 JD / 职责要求（可选）"
          />
          <div class="workspace-inline-actions">
            <button
              class="ghost-button compact-button"
              type="button"
              @click="cancelProjectEdit"
            >
              取消
            </button>
            <button
              class="primary-button compact-button"
              type="submit"
              :disabled="!editingProjectName"
            >
              保存
            </button>
          </div>
        </form>

        <div v-show="isProjectOpen(project)" class="workspace-conversations">
          <form
            v-if="showConversationFormFor === project.id"
            class="workspace-inline-form compact"
            @submit.prevent="submitConversation(project.id)"
          >
            <input
              v-model.trim="conversationName"
              class="text-input"
              placeholder="请输入会话名称"
            />
            <div class="workspace-inline-actions">
              <button
                class="ghost-button compact-button"
                type="button"
                @click="toggleConversationForm(project.id)"
              >
                取消
              </button>
              <button
                class="primary-button compact-button"
                type="submit"
                :disabled="!conversationName"
              >
                创建会话
              </button>
            </div>
          </form>

          <div
            v-if="!project.conversations.length"
            class="mini-empty-card compact-empty-line"
          >
            暂无会话。
          </div>

          <!-- 会话工具栏：悬浮在当前会话右侧，点击图标触发置顶、重命名、删除。 -->
          <div
            v-for="conversation in project.conversations"
            :key="conversation.id"
            :class="[
              'conversation-item',
              hoveredConversationId === conversation.id ? 'hovering' : '',
            ]"
            @mouseenter="hoveredConversationId = conversation.id"
            @mouseleave="hoveredConversationId = ''"
          >
            <button
              :class="[
                'conversation-chip',
                activeConversationId === conversation.id ? 'active' : '',
              ]"
              :title="conversation.name"
              :aria-current="
                activeConversationId === conversation.id ? 'true' : undefined
              "
              @click="emit('activate-conversation', conversation.id)"
            >
              <div class="conversation-chip-main">
                <strong>{{ conversation.name }}</strong>
              </div>
            </button>

            <div
              class="conversation-tool-row workspace-tools-popover floating-conversation-tools"
            >
              <button
                class="icon-tool-button"
                :title="conversation.pinned ? '取消置顶' : '置顶会话'"
                @click="emit('toggle-pin-conversation', conversation.id)"
              >
                <StarFilled v-if="conversation.pinned" /><Star v-else />
              </button>
              <button
                class="icon-tool-button"
                title="重命名会话"
                aria-label="重命名会话"
                @click="beginEditConversation(conversation)"
              >
                <EditPen />
              </button>
              <button
                class="icon-tool-button danger"
                :title="
                  project.conversations.length <= 1
                    ? '每个项目至少需要保留一个会话'
                    : '删除会话'
                "
                aria-label="删除会话"
                :disabled="project.conversations.length <= 1"
                @click="emit('delete-conversation', conversation.id)"
              >
                <Delete />
              </button>
            </div>
          </div>

          <form
            v-if="
              editingConversationId &&
              project.conversations.some(
                (item) => item.id === editingConversationId,
              )
            "
            class="workspace-inline-form compact"
            @submit.prevent="submitConversationRename(editingConversationId)"
          >
            <input
              v-model.trim="editingConversationName"
              class="text-input"
              placeholder="输入新的会话名称"
            />
            <div class="workspace-inline-actions">
              <button
                class="ghost-button compact-button"
                type="button"
                @click="cancelConversationEdit"
              >
                取消
              </button>
              <button
                class="primary-button compact-button"
                type="submit"
                :disabled="!editingConversationName"
              >
                保存
              </button>
            </div>
          </form>
        </div>
      </article>
    </div>
  </div>
</template>

<script setup>
import { computed, ref, watch } from "vue";
import {
  ArrowDown,
  ArrowRight,
  Delete,
  EditPen,
  Plus,
  Star,
  StarFilled,
} from "@element-plus/icons-vue";

const props = defineProps({
  // projects 来自后端工作区数据，结构是 project.conversations。
  projects: { type: Array, default: () => [] },
  // 可选目标岗位；自定义历史岗位也会由 roleChoices 自动保留。
  roleOptions: { type: Array, default: () => [] },
  activeProjectId: { type: String, default: "" },
  activeConversationId: { type: String, default: "" },
  // 父组件通过改变 key 来触发本组件打开“新建项目/新建会话”表单。
  createProjectKey: { type: Number, default: 0 },
  createConversationKey: { type: Number, default: 0 },
});

const emit = defineEmits([
  "create-project",
  "activate-project",
  "rename-project",
  "toggle-pin-project",
  "delete-project",
  "create-conversation",
  "activate-conversation",
  "rename-conversation",
  "toggle-pin-conversation",
  "delete-conversation",
]);

// 这些都是局部表单 / hover 状态，用 ref 最合适。
// ref 常用于字符串、布尔值、数字这类简单状态；模板里会自动解包，不需要 .value。
const showProjectForm = ref(false);
const projectName = ref("");
const projectRole = ref("");
const projectCompany = ref("");
const projectCity = ref("");
const projectJd = ref("");
const showConversationFormFor = ref("");
const conversationName = ref("");
const editingProjectId = ref("");
const editingProjectName = ref("");
const editingProjectRole = ref("");
const editingProjectCompany = ref("");
const editingProjectCity = ref("");
const editingProjectJd = ref("");
const editingConversationId = ref("");
const editingConversationName = ref("");
const hoveredProjectId = ref("");
const hoveredConversationId = ref("");
const openedProjectIds = ref({});

const visibleProjects = computed(() =>
  [...props.projects]
    .sort(
      (first, second) =>
        Number(Boolean(second.pinned)) - Number(Boolean(first.pinned)),
    )
    .map((project) => ({
      ...project,
      conversations: [...(project.conversations || [])].sort(
        (first, second) =>
          Number(Boolean(second.pinned)) - Number(Boolean(first.pinned)),
      ),
    })),
);

const roleChoices = computed(() => [
  ...new Set(
    [...props.roleOptions, projectRole.value, editingProjectRole.value].filter(
      (role) => role && role !== "未设置岗位",
    ),
  ),
]);

// 点击项目主区域时切换为当前项目，同时保留展开/收起能力。
const handleProjectSelect = (project) => {
  const isActive = props.activeProjectId === project.id;
  // 后端要求项目下至少有一个会话才能激活；
  // 空项目直接展开并打开“新建会话”表单，避免发出必然失败的激活请求。
  if (!(project.conversations || []).length) {
    openedProjectIds.value = { ...openedProjectIds.value, [project.id]: true };
    conversationName.value = "";
    showConversationFormFor.value = project.id;
    return;
  }
  toggleProjectOpen(project);
  if (!isActive) {
    emit("activate-project", project.id);
  }
};

// 重置新建表单，并把首个可选岗位作为新空间的初始目标。
const resetProjectForm = () => {
  projectName.value = "";
  projectRole.value = props.roleOptions[0] || "";
  projectCompany.value = "";
  projectCity.value = "";
  projectJd.value = "";
};

// 取消创建并清空本次未提交的岗位信息。
const cancelProjectCreate = () => {
  resetProjectForm();
  showProjectForm.value = false;
};

watch(
  () => [props.projects, props.activeProjectId],
  () => {
    // 当前激活项目默认展开，让用户切换会话后能看到自己在哪个项目里。
    if (
      props.activeProjectId &&
      openedProjectIds.value[props.activeProjectId] !== false
    ) {
      openedProjectIds.value = {
        ...openedProjectIds.value,
        [props.activeProjectId]: true,
      };
    }
  },
  { immediate: true, deep: true },
);

watch(
  () => props.createProjectKey,
  (value, oldValue) => {
    // 父组件点击“新建项目”后 key 会变化，本组件 watch 到变化就打开表单。
    if (value !== oldValue) {
      resetProjectForm();
      showProjectForm.value = true;
    }
  },
);

watch(
  () => props.createConversationKey,
  (value, oldValue) => {
    // 新建会话有两种情况：没有项目时挂到默认项目；有项目时挂到当前项目。
    if (value === oldValue) return;
    conversationName.value = "";
    const targetProject =
      visibleProjects.value.find(
        (project) => project.id === props.activeProjectId,
      ) || visibleProjects.value[0];
    if (targetProject) {
      openedProjectIds.value = {
        ...openedProjectIds.value,
        [targetProject.id]: true,
      };
      showConversationFormFor.value = targetProject.id;
    }
  },
);

function isProjectOpen(project) {
  if (openedProjectIds.value[project.id] === undefined) {
    return project.id === props.activeProjectId;
  }
  return Boolean(openedProjectIds.value[project.id]);
}

// 展开/收起项目只影响前端展示，不会请求后端。
function toggleProjectOpen(project) {
  openedProjectIds.value = {
    ...openedProjectIds.value,
    [project.id]: !isProjectOpen(project),
  };
}

/**
 * 组装项目卡片的悬浮标题，把岗位、公司、城市和得分集中到 tooltip。
 * @param {Object} project 项目对象
 * @returns {string} 悬浮提示文案
 */
const buildProjectTitle = (project) => {
  const parts = [project.name];
  const role =
    project.role_name && project.role_name !== "未设置岗位"
      ? project.role_name
      : "";
  const org = [project.company, project.city].filter(Boolean).join(" · ");
  if (role) parts.push(`岗位：${role}`);
  if (org) parts.push(`地点：${org}`);
  if (project.latest_score != null)
    parts.push(`最近得分：${project.latest_score}`);
  return parts.join("｜");
};

// 校验并提交完整项目表单，真正的创建由父组件调用后端接口。
const submitProject = () => {
  if (!projectName.value) return;
  emit(
    "create-project",
    {
      name: projectName.value,
      role_name: projectRole.value,
      company: projectCompany.value,
      city: projectCity.value,
      jd_text: projectJd.value,
    },
    (success) => {
      if (success) {
        resetProjectForm();
        showProjectForm.value = false;
      }
    },
  );
};

/**
 * 进入编辑态并复制当前项目信息，避免直接修改 props。
 * @param {Object} project 待编辑项目
 * @returns {void}
 */
const beginEditProject = (project) => {
  editingProjectId.value = project.id;
  editingProjectName.value = project.name;
  editingProjectRole.value =
    project.role_name === "未设置岗位" ? "" : project.role_name || "";
  editingProjectCompany.value = project.company || "";
  editingProjectCity.value = project.city || "";
  editingProjectJd.value = project.jd_text || "";
};

// 取消编辑并清理未提交的岗位信息。
const cancelProjectEdit = () => {
  editingProjectId.value = "";
  editingProjectName.value = "";
  editingProjectRole.value = "";
  editingProjectCompany.value = "";
  editingProjectCity.value = "";
  editingProjectJd.value = "";
};

/**
 * 提交项目名称和岗位信息修改。
 * @param {string} projectId 项目 ID
 * @returns {void}
 */
const submitProjectRename = (projectId) => {
  if (!editingProjectName.value) return;
  emit(
    "rename-project",
    projectId,
    {
      name: editingProjectName.value,
      role_name: editingProjectRole.value,
      company: editingProjectCompany.value,
      city: editingProjectCity.value,
      jd_text: editingProjectJd.value,
    },
    (success) => {
      if (success) cancelProjectEdit();
    },
  );
};

function toggleConversationForm(projectId) {
  showConversationFormFor.value =
    showConversationFormFor.value === projectId ? "" : projectId;
  conversationName.value = "";
}

function submitConversation(projectId) {
  // 创建会话同样只抛事件，接口请求集中放在 useInterviewApp 里。
  if (!conversationName.value) return;
  emit("create-conversation", projectId, conversationName.value, (success) => {
    if (success) {
      conversationName.value = "";
      showConversationFormFor.value = "";
    }
  });
}

function beginEditConversation(conversation) {
  editingConversationId.value = conversation.id;
  editingConversationName.value = conversation.name;
}

function cancelConversationEdit() {
  editingConversationId.value = "";
  editingConversationName.value = "";
}

function submitConversationRename(conversationId) {
  if (!editingConversationName.value) return;
  emit(
    "rename-conversation",
    conversationId,
    editingConversationName.value,
    (success) => {
      if (success) cancelConversationEdit();
    },
  );
}
</script>
