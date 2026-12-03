<template>
  <!-- AppSidebar 是左侧工作台导航，不直接请求后端，只把用户操作通过 emit 抛给 App.vue/composable。 -->
  <aside class="sidebar">
    <div class="sidebar-hero">
      <div class="sidebar-brand-row">
        <button
          class="sidebar-icon-button"
          type="button"
          :aria-label="collapsed ? '展开侧栏' : '收起侧栏'"
          :aria-expanded="!collapsed"
          @click="emit('toggle-collapse')"
        >
          <Expand v-if="collapsed" /><Fold v-else />
        </button>
        <div v-show="!collapsed" class="sidebar-brand">智能面试辅导系统</div>
        <button
          class="sidebar-icon-button"
          v-show="!collapsed"
          title="返回首页"
          aria-label="返回首页"
          @click="emit('go-landing')"
        >
          <House />
        </button>
      </div>
    </div>

    <nav v-show="!collapsed" class="sidebar-navigation" aria-label="工作台导航">
      <!-- 工作台模式：点击后会触发 open-mode，App.vue 再负责改路由和同步 mode。 -->
      <section class="sidebar-section">
        <button
          class="sidebar-section-toggle"
          :aria-expanded="expandedSections.mode"
          @click="toggleSection('mode')"
        >
          <span>工作台模式</span>
          <ArrowRight class="section-chevron" aria-hidden="true" />
        </button>
        <div
          v-show="expandedSections.mode"
          class="mode-switcher sidebar-section-body"
          :inert="isTyping || Boolean(loadingAction)"
        >
          <button
            :class="['mode-button', mode === QA_MODE ? 'active' : '']"
            @click="emit('open-mode', QA_MODE)"
          >
            <ChatDotRound aria-hidden="true" />
            问答模式
          </button>
          <button
            :class="['mode-button', mode === INTERVIEW_MODE ? 'active' : '']"
            @click="emit('open-mode', INTERVIEW_MODE)"
          >
            <Microphone aria-hidden="true" />
            模拟面试
          </button>
          <button
            :class="['mode-button', mode === HISTORY_MODE ? 'active' : '']"
            @click="emit('open-mode', HISTORY_MODE)"
          >
            <Clock aria-hidden="true" />
            历史面试
          </button>
        </div>
      </section>

      <!-- 只有面试官和管理员能看到后台入口，普通候选人不会展示。 -->
      <section
        v-if="['interviewer', 'admin'].includes(auth.user?.role)"
        class="sidebar-section"
      >
        <button
          class="sidebar-section-toggle"
          :aria-expanded="expandedSections.platform"
          @click="toggleSection('platform')"
        >
          <span>角色后台</span>
          <ArrowRight class="section-chevron" aria-hidden="true" />
        </button>
        <div v-show="expandedSections.platform" class="sidebar-section-body">
          <button
            v-if="auth.user?.role === 'admin'"
            class="mode-button platform-entry-button"
            @click="emit('open-platform', 'admin')"
          >
            平台管理
          </button>
          <button
            class="mode-button platform-entry-button"
            @click="emit('open-platform', 'interviewer')"
          >
            {{ auth.user?.role === "admin" ? "面试业务" : "企业面试官后台" }}
          </button>
        </div>
      </section>

      <!-- 知识库导入：文件选择交给 input，真正上传和解析由父组件调用后端接口完成。 -->
      <section class="sidebar-section">
        <button
          class="sidebar-section-toggle"
          :aria-expanded="expandedSections.knowledge"
          @click="toggleSection('knowledge')"
        >
          <span>知识库</span>
          <ArrowRight class="section-chevron" aria-hidden="true" />
        </button>
        <div v-show="expandedSections.knowledge" class="sidebar-section-body">
          <!-- 原生文件控件的样式无法完全统一，这里隐藏 input，用 label 呈现选择结果。 -->
          <KnowledgeLibrary />
        </div>
      </section>

      <!-- 项目空间已收进各模式工作台（问答/模拟面试）内部，侧栏不再展示。 -->

      <!-- LangSmith 调试开关：用于观察 LLM/Agent 执行链路，配置仍然只保存在前端状态和后端环境中。 -->
      <section class="sidebar-section langsmith-hover-panel">
        <button
          class="sidebar-section-toggle"
          :aria-expanded="expandedSections.langsmith"
          @click="toggleSection('langsmith')"
        >
          <span>LangSmith</span>
          <ArrowRight class="section-chevron" aria-hidden="true" />
        </button>
        <div
          v-show="expandedSections.langsmith"
          class="sidebar-section-body langsmith-compact-row"
        >
          <label class="checkbox-row">
            <input
              type="checkbox"
              :checked="langsmith.enabled"
              @change="
                emit('update:langsmith', {
                  ...langsmith,
                  enabled: $event.target.checked,
                })
              "
            />
            <span>开启调试</span>
          </label>
        </div>

        <div
          v-show="expandedSections.langsmith"
          class="langsmith-hover-content"
        >
          <input
            class="text-input"
            type="password"
            placeholder="LangSmith API Key"
            :value="langsmithKeyDraft"
            @input="handleLangsmithKeyInput"
          />
          <input
            class="text-input"
            placeholder="LangSmith Project"
            :value="langsmith.project"
            @input="
              emit('update:langsmith', {
                ...langsmith,
                project: $event.target.value,
              })
            "
          />
          <button
            class="primary-button-2"
            :disabled="loadingAction === 'langsmith'"
            @click="emit('save-langsmith')"
          >
            {{
              loadingAction === "langsmith"
                ? "应用中..."
                : "应用 LangSmith 设置"
            }}
          </button>
          <div class="mini-tip">{{ langsmithStatus }}</div>
        </div>
      </section>

      <section class="sidebar-section">
        <button
          class="sidebar-section-toggle"
          :aria-expanded="expandedSections.history"
          @click="toggleSection('history')"
        >
          <span>历史概览</span>
          <ArrowRight class="section-chevron" aria-hidden="true" />
        </button>
        <div
          v-show="expandedSections.history"
          class="mini-tip sidebar-section-body"
        >
          累计历史面试记录：{{ historyCount }} 条
        </div>
      </section>
    </nav>
    <footer v-show="!collapsed" class="sidebar-account">
      <div class="user-card sidebar-brand-row">
        <div>
          <div class="user-name">{{ auth.user?.display_name || "未登录" }}</div>
          <div class="user-email">{{ auth.user?.email || "" }}</div>
        </div>
        <button
          class="sidebar-icon-button"
          title="退出登录"
          :disabled="Boolean(loadingAction)"
          @click="emit('logout')"
        >
          <span v-if="loadingAction === 'logout'">…</span>
          <SwitchButton v-else />
        </button>
      </div>
    </footer>
  </aside>
</template>

<script setup>
import KnowledgeLibrary from "./KnowledgeLibrary.vue";
import { reactive, ref } from "vue";
import {
  ArrowRight,
  Expand,
  Fold,
  ChatDotRound,
  Clock,
  House,
  Microphone,
  SwitchButton,
} from "@element-plus/icons-vue";
import { HISTORY_MODE, INTERVIEW_MODE, QA_MODE } from "../constants.js";

const props = defineProps({
  collapsed: { type: Boolean, default: false },
  auth: { type: Object, required: true },
  langsmith: { type: Object, required: true },
  langsmithStatus: { type: String, default: "" },
  loadingAction: { type: String, default: "" },
  isTyping: { type: Boolean, default: false },
  mode: { type: String, default: QA_MODE },
  historyCount: { type: Number, default: 0 },
});

const emit = defineEmits([
  "toggle-collapse",
  "logout",
  "go-landing",
  "open-mode",
  "open-platform",
  "update:langsmith",
  "save-langsmith",
]);

// 侧栏分组只影响本组件展示，属于局部 UI 状态。
// reactive 适合管理对象形式的响应式数据，例如多个折叠面板的展开/收起状态。
const expandedSections = reactive({
  platform: true,
  knowledge: false,
  mode: true,
  langsmith: false,
  history: false,
});

// LangSmith Key 输入框只保存用户的新输入，不回显后端下发的已有密钥。
const langsmithKeyDraft = ref("");

/**
 * 处理 LangSmith Key 输入并同步给父组件。
 * @param {Event} event 输入框 input 事件
 * @returns {void}
 */
const handleLangsmithKeyInput = (event) => {
  langsmithKeyDraft.value = event.target.value;
  emit("update:langsmith", { ...props.langsmith, api_key: event.target.value });
};

function toggleSection(key) {
  expandedSections[key] = !expandedSections[key];
}
</script>
