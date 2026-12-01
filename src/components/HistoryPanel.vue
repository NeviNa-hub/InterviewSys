<template>
  <section class="history-shell">
    <div class="history-list-card">
      <div class="history-header">
        <h2>历史面试记录</h2>
        <button
          class="ghost-button compact-button"
          :disabled="loadingAction === 'history'"
          @click="emit('refresh-history')"
        >
          {{ loadingAction === "history" ? "刷新中..." : "刷新列表" }}
        </button>
      </div>

      <PanelSkeleton
        v-if="loadingAction === 'history' && !records.length"
        :rows="3"
        compact
      />

      <div v-else-if="!records.length" class="welcome-panel compact-empty">
        <h2>还没有历史面试记录</h2>
        <p>完成一轮模拟面试并生成报告后，这里会自动沉淀成历史记录。</p>
      </div>

      <div v-else class="history-list">
        <button
          v-for="record in records"
          :key="record.id"
          :class="[
            'history-item',
            selectedRecord?.id === record.id ? 'active' : '',
          ]"
          :disabled="loadingAction === 'history'"
          @click="emit('open-record', record.id)"
        >
          <div class="history-item-top">
            <strong>{{ record.role_name || "未命名岗位" }}</strong>
            <span>{{ formatScore(record.score) }}</span>
          </div>
          <div class="history-item-meta">
            {{ formatDate(record.created_at) }}
          </div>
          <div class="history-item-meta">
            {{
              record.resume_filename
                ? `简历：${record.resume_filename}`
                : "未上传简历"
            }}
          </div>
        </button>
      </div>
    </div>

    <div class="history-detail-card">
      <PanelSkeleton v-if="loadingAction === 'history'" :rows="4" />

      <div v-else-if="!selectedRecord" class="welcome-panel compact-empty">
        <h2>选择一条历史记录</h2>
        <p>你可以查看完整报告，也可以一键恢复到当前面试面板里继续复盘。</p>
      </div>

      <template v-else>
        <div class="history-header">
          <h2>{{ selectedRecord.role_name || "未命名岗位" }}</h2>
          <div class="history-actions">
            <button
              class="ghost-button compact-button"
              :disabled="isTyping"
              @click="confirmRestore(selectedRecord.id)"
            >
              恢复到当前会话
            </button>
            <a
              v-if="selectedRecord.report_file"
              class="text-button"
              :href="
                apiUrl(`/api/history/interviews/${selectedRecord.id}/download`)
              "
              download
              >下载报告</a
            >
          </div>
        </div>

        <div class="info-banner history-meta-banner">
          <span>时间：{{ formatDate(selectedRecord.created_at) }}</span>
          <span>得分：{{ formatScore(selectedRecord.score) }}</span>
          <span>{{
            selectedRecord.resume_filename
              ? `简历：${selectedRecord.resume_filename}`
              : "未上传简历"
          }}</span>
        </div>

        <h3 class="history-section-title">面试报告</h3>
        <article class="report-content history-report">
          {{ selectedRecord.report_text || "暂无报告内容" }}
        </article>

        <!-- 历史详情和正常聊天区都复用 ChatHistory，
             说明这个组件已经被抽成了通用消息渲染层。 -->
        <h3 class="history-section-title">面试对话</h3>
        <ChatHistory
          v-if="selectedRecord.history?.length"
          :key="selectedRecord.id"
          :messages="selectedRecord.history"
        />
        <p v-else class="history-item-meta">暂无对话记录</p>
      </template>
    </div>
  </section>
</template>

<script setup>
import { apiUrl } from "../api/client.js";
import ChatHistory from "./ChatHistory.vue";
import PanelSkeleton from "./PanelSkeleton.vue";

defineProps({
  records: {
    type: Array,
    default: () => [],
  },
  selectedRecord: {
    type: Object,
    default: null,
  },
  loadingAction: {
    type: String,
    default: "",
  },
  isTyping: { type: Boolean, default: false },
});

// 这是一个典型的“主从视图”：
// 左侧是记录列表，右侧是当前记录详情。
const emit = defineEmits(["refresh-history", "open-record", "restore-record"]);

/** @param {string} value 时间字符串 @returns {string} 本地时间 */
const formatDate = (value) => {
  if (!value) return "时间未知";
  const timestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(
    value,
  )
    ? `${value}Z`
    : value;
  const date = new Date(timestamp);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString("zh-CN", { hour12: false });
};

/** @param {number|null} score 面试得分 @returns {string} 得分文案 */
const formatScore = (score) => (score == null ? "暂无评分" : `${score} / 100`);

/** @param {string} recordId 历史记录 ID @returns {void} */
const confirmRestore = (recordId) => {
  if (window.confirm("恢复后会替换当前会话的面试内容，确定继续吗？")) {
    emit("restore-record", recordId);
  }
};
</script>
