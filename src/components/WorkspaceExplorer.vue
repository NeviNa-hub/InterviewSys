<template>
  <!-- 空间管理列表：只负责展示与操作入口，新建/编辑统一由父组件的弹窗完成。 -->
  <div class="workspace-section">
    <div class="workspace-tree">
      <div v-if="!visibleProjects.length" class="space-empty">
        {{ isInterviewMode ? "暂无面试项目。" : "暂无问答项目。" }}
      </div>
      <article
        v-for="project in visibleProjects"
        :key="project.id"
        :class="[
          'space-project',
          activeProjectId === project.id ? 'is-active' : '',
        ]"
        @mouseenter="hoveredProjectId = project.id"
        @mouseleave="hoveredProjectId = ''"
      >
        <div class="space-project-head">
          <!-- 项目折叠按钮：展开时向下箭头，收起时向右箭头。 -->
          <button
            class="space-toggle"
            type="button"
            :aria-label="isProjectOpen(project) ? '收起项目' : '展开项目'"
            :aria-expanded="isProjectOpen(project)"
            @click="toggleProjectOpen(project)"
          >
            <component :is="isProjectOpen(project) ? ArrowDown : ArrowRight" />
          </button>
          <button
            class="space-project-main"
            type="button"
            :title="buildProjectTitle(project)"
            @click="handleProjectSelect(project)"
          >
            <strong class="space-project-name">{{ project.name }}</strong>
            <span
              v-if="
                isInterviewMode &&
                project.role_name &&
                project.role_name !== '未设置岗位'
              "
              class="space-project-meta"
            >
              {{ project.role_name }}
            </span>
            <span v-if="isInterviewMode" class="space-project-meta">
              {{
                project.latest_score == null
                  ? "暂无得分"
                  : `${project.latest_score} 分`
              }}
            </span>
          </button>
          <!-- 项目工具栏：悬停时显示在行尾，悬停本身不影响展开状态。 -->
          <div
            v-if="hoveredProjectId === project.id"
            class="space-project-actions"
          >
            <button
              class="space-icon-btn"
              type="button"
              :title="isInterviewMode ? '新建面试场次' : '新建会话'"
              :aria-label="isInterviewMode ? '新建面试场次' : '新建会话'"
              @click="emit('create-conversation', project.id)"
            >
              <Plus />
            </button>
            <button
              class="space-icon-btn"
              type="button"
              :title="project.pinned ? '取消置顶项目' : '置顶项目'"
              :aria-label="project.pinned ? '取消置顶项目' : '置顶项目'"
              @click="emit('toggle-pin-project', project.id)"
            >
              <StarFilled v-if="project.pinned" /><Star v-else />
            </button>
            <button
              class="space-icon-btn"
              type="button"
              title="编辑项目"
              aria-label="编辑项目"
              @click="emit('edit-project', project)"
            >
              <EditPen />
            </button>
            <button
              class="space-icon-btn is-danger"
              type="button"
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

        <div v-show="isProjectOpen(project)" class="space-conversations">
          <div v-if="!project.conversations.length" class="space-empty compact">
            {{
              isInterviewMode
                ? "暂无面试场次，点击项目右侧的加号新建。"
                : "暂无会话，点击项目右侧的加号新建。"
            }}
          </div>
          <!-- 会话行：悬停时右侧出现置顶、重命名、删除。 -->
          <div
            v-for="conversation in project.conversations"
            :key="conversation.id"
            class="space-conversation"
            @mouseenter="hoveredConversationId = conversation.id"
            @mouseleave="hoveredConversationId = ''"
          >
            <button
              :class="[
                'space-conversation-chip',
                activeConversationId === conversation.id ? 'is-active' : '',
              ]"
              type="button"
              :title="conversation.name"
              :aria-current="
                activeConversationId === conversation.id ? 'true' : undefined
              "
              @click="emit('activate-conversation', conversation.id)"
            >
              <span class="space-conversation-name">{{
                conversation.name
              }}</span>
              <span
                v-if="conversationMetaText(conversation)"
                class="space-conversation-meta"
              >
                {{ conversationMetaText(conversation) }}
              </span>
            </button>

            <div
              v-if="hoveredConversationId === conversation.id"
              class="space-conversation-tools"
            >
              <button
                class="space-icon-btn"
                type="button"
                :title="
                  (conversation.pinned ? '取消置顶' : '置顶') +
                  conversationEntityLabel
                "
                :aria-label="
                  (conversation.pinned ? '取消置顶' : '置顶') +
                  conversationEntityLabel
                "
                @click="emit('toggle-pin-conversation', conversation.id)"
              >
                <StarFilled v-if="conversation.pinned" /><Star v-else />
              </button>
              <button
                class="space-icon-btn"
                type="button"
                :title="`重命名${conversationEntityLabel}`"
                :aria-label="`重命名${conversationEntityLabel}`"
                @click="emit('rename-conversation', conversation)"
              >
                <EditPen />
              </button>
              <button
                class="space-icon-btn is-danger"
                type="button"
                :title="
                  project.conversations.length <= 1
                    ? `每个项目至少需要保留一个${conversationEntityLabel}`
                    : `删除${conversationEntityLabel}`
                "
                :aria-label="`删除${conversationEntityLabel}`"
                :disabled="project.conversations.length <= 1"
                @click="emit('delete-conversation', conversation.id)"
              >
                <Delete />
              </button>
            </div>
          </div>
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
  // 当前工作台模式：qa 或 interview，决定展示哪些元信息。
  mode: { type: String, default: "qa" },
  // projects 来自后端工作区数据，结构是 project.conversations。
  projects: { type: Array, default: () => [] },
  activeProjectId: { type: String, default: "" },
  activeConversationId: { type: String, default: "" },
});

const emit = defineEmits([
  "activate-project",
  "edit-project",
  "toggle-pin-project",
  "delete-project",
  "create-conversation",
  "activate-conversation",
  "rename-conversation",
  "toggle-pin-conversation",
  "delete-conversation",
]);

const hoveredProjectId = ref("");
const hoveredConversationId = ref("");
const openedProjectIds = ref({});

// 问答空间不展示岗位和面试得分。
const isInterviewMode = computed(() => props.mode !== "qa");
// 面试模式下会话统一按“面试场次”称呼。
const conversationEntityLabel = computed(() =>
  isInterviewMode.value ? "面试场次" : "会话",
);

/**
 * 会话副信息：面试场次显示状态与得分，问答会话显示消息数。
 * @param {Object} conversation 会话摘要
 * @returns {string} 副信息文案
 */
const conversationMetaText = (conversation) => {
  if (isInterviewMode.value) {
    if (conversation.interview_finished) {
      return `已结束 · ${Number(conversation.interview_score || 0)} 分`;
    }
    if (conversation.interview_started) return "进行中";
    return typeof conversation.interview_started === "boolean" ? "未开始" : "";
  }
  const messageCount = Number(conversation.qa_count || 0);
  return messageCount ? `${messageCount} 条消息` : "暂无消息";
};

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

/**
 * 计算项目是否展开，默认只展开当前激活项目。
 * @param {Object} project 项目对象
 * @returns {boolean} 是否展开
 */
const isProjectOpen = (project) => {
  if (openedProjectIds.value[project.id] === undefined) {
    return project.id === props.activeProjectId;
  }
  return Boolean(openedProjectIds.value[project.id]);
};

/**
 * 展开/收起项目，只影响前端展示。
 * @param {Object} project 项目对象
 * @returns {void}
 */
const toggleProjectOpen = (project) => {
  openedProjectIds.value = {
    ...openedProjectIds.value,
    [project.id]: !isProjectOpen(project),
  };
};

/**
 * 点击项目主区域：有会话则展开并激活，没有会话则直接引导新建会话。
 * @param {Object} project 项目对象
 * @returns {void}
 */
const handleProjectSelect = (project) => {
  if (!(project.conversations || []).length) {
    emit("create-conversation", project.id);
    return;
  }
  toggleProjectOpen(project);
  if (props.activeProjectId !== project.id) {
    emit("activate-project", project.id);
  }
};

/**
 * 组装项目卡片的悬浮标题：面试项目附带岗位、地点和得分，问答项目只显示名称。
 * @param {Object} project 项目对象
 * @returns {string} 悬浮提示文案
 */
const buildProjectTitle = (project) => {
  const parts = [project.name];
  if (!isInterviewMode.value) {
    return parts.join("｜");
  }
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
</script>
