<template>
  <!-- 项目/会话树组件：负责展示项目空间、会话列表、创建/重命名/删除等操作入口。 -->
  <div class="workspace-section">
    <form
      v-if="showProjectForm"
      class="workspace-inline-form"
      @submit.prevent="submitProject"
    >
      <!-- v-model.trim 是很典型的 Vue 表单写法：
           v-model 做双向绑定，.trim 会自动去掉首尾空格。 -->
      <input
        v-model.trim="projectName"
        class="text-input"
        placeholder="请输入项目名称"
      />
      <div class="workspace-inline-actions">
        <button
          class="ghost-button compact-button"
          type="button"
          @click="
            showProjectForm = false;
            projectName = '';
          "
        >
          取消
        </button>
        <button
          class="primary-button compact-button"
          type="submit"
          :disabled="!projectName"
        >
          创建项目
        </button>
      </div>
    </form>

    <!-- 有项目后，按“项目 -> 会话”的树形结构展示。 -->
    <div class="workspace-tree">
      <div v-if="!visibleProjects.length" class="mini-empty-card">
        暂无项目，创建项目后即可开始会话。
      </div>
      <article
        v-for="project in visibleProjects"
        :key="project.id"
        :class="[
          'workspace-project-card',
          { 'ungrouped-conversations': project.id === defaultGroupId },
          activeProjectId === project.id ? 'active' : '',
          hoveredProjectId === project.id ? 'hovering' : '',
        ]"
        @mouseenter="hoveredProjectId = project.id"
        @mouseleave="hoveredProjectId = ''"
      >
        <div v-if="project.id !== defaultGroupId" class="workspace-item-row">
          <!-- 项目折叠按钮：展开时向下箭头，收起时向右箭头。 -->
          <button
            class="workspace-project-toggle"
            type="button"
            :aria-label="isProjectOpen(project) ? '收起项目' : '展开项目'"
            :aria-expanded="isProjectOpen(project)"
            @click="toggleProjectOpen(project)"
          >
            {{ isProjectOpen(project) ? "⌄" : ">" }}
          </button>
          <button
            class="workspace-item-main"
            type="button"
            :title="project.name"
            @click="toggleProjectOpen(project)"
          >
            <StarFilled
              v-if="project.pinned"
              class="workspace-pinned-icon"
              aria-label="已置顶"
            />
            <strong>{{ project.name }}</strong>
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
              title="重命名项目"
              aria-label="重命名项目"
              @click="beginEditProject(project)"
            >
              <EditPen />
            </button>
            <button
              class="icon-tool-button danger"
              title="删除项目"
              aria-label="删除项目"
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
            placeholder="输入新的项目名称"
          />
          <div class="workspace-inline-actions">
            <button
              class="ghost-button compact-button"
              type="button"
              @click="cancelProjectEdit"
            >
              取消
            </button>
            <button class="primary-button compact-button" type="submit">
              保存
            </button>
          </div>
        </form>

        <div
          v-show="project.id === defaultGroupId || isProjectOpen(project)"
          class="workspace-conversations"
        >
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
                <StarFilled
                  v-if="conversation.pinned"
                  class="workspace-pinned-icon"
                  aria-label="已置顶"
                />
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
                title="删除会话"
                aria-label="删除会话"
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
              <button class="primary-button compact-button" type="submit">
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
  Delete,
  EditPen,
  Plus,
  Star,
  StarFilled,
} from "@element-plus/icons-vue";

const props = defineProps({
  // projects 来自后端工作区数据，结构是 project.conversations。
  projects: { type: Array, default: () => [] },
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
const showConversationFormFor = ref("");
const conversationName = ref("");
const editingProjectId = ref("");
const editingProjectName = ref("");
const editingConversationId = ref("");
const editingConversationName = ref("");
const hoveredProjectId = ref("");
const hoveredConversationId = ref("");
const openedProjectIds = ref({});

// 旧工作区没有默认项目标记；只扁平展示初始位置且仍沿用默认名称的项目。
const defaultGroupId = computed(() => {
  const first = props.projects[0];
  return first?.name === "默认项目" ? first.id : null;
});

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

function submitProject() {
  // 简单校验：项目名为空时不提交。真正的创建由父组件调用后端接口。
  if (!projectName.value) return;
  emit("create-project", projectName.value, (success) => {
    if (success) {
      projectName.value = "";
      showProjectForm.value = false;
    }
  });
}

function beginEditProject(project) {
  // 进入编辑态时，把当前名称拷贝到输入框。
  editingProjectId.value = project.id;
  editingProjectName.value = project.name;
}

function cancelProjectEdit() {
  editingProjectId.value = "";
  editingProjectName.value = "";
}

function submitProjectRename(projectId) {
  if (!editingProjectName.value) return;
  emit("rename-project", projectId, editingProjectName.value, (success) => {
    if (success) cancelProjectEdit();
  });
}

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
