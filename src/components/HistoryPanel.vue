<template>
  <section class="history-shell">
    <div class="history-list-card">
      <div class="history-panel-head">
        <h2>历史面试记录</h2>
        <button
          class="history-refresh-button"
          type="button"
          :disabled="Boolean(loadingAction) || isTyping"
          @click="emit('refresh-history')"
        >
          {{ loadingAction === "history" ? "刷新中..." : "刷新列表" }}
        </button>
      </div>

      <label class="history-search">
        <Search aria-hidden="true" />
        <input
          v-model.trim="keyword"
          type="search"
          placeholder="搜索岗位 / 标签"
        />
      </label>

      <PanelSkeleton
        v-if="loadingAction === 'history' && !records.length"
        :rows="3"
        compact
      />

      <div v-else-if="!records.length" class="history-empty">
        <strong>还没有历史面试记录</strong>
        <p>完成一轮模拟面试并生成报告后，这里会自动沉淀成历史面试。</p>
      </div>

      <div v-else-if="!filteredRecords.length" class="history-empty">
        <strong>没有匹配的记录</strong>
        <p>换一个岗位名或标签关键词再试试。</p>
      </div>

      <div v-else class="history-list">
        <button
          v-for="record in filteredRecords"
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
            <span class="history-item-score">
              <b>{{ formatScoreValue(record.score) }}</b>
              <em>/100</em>
            </span>
          </div>
          <div class="history-item-tags">
            <span class="history-tag strong">{{
              scoreLabel(record.score)
            }}</span>
            <span class="history-tag">
              {{ record.resume_filename ? "已上传简历" : "未上传简历" }}
            </span>
            <span v-if="record.report_file" class="history-tag"
              >报告已生成</span
            >
          </div>
          <div class="history-item-meta">
            {{ formatDate(record.created_at) }}
          </div>
        </button>
      </div>

      <!-- 分页由后端返回的 total/page/page_size 驱动，切换页码时重新请求该页。 -->
      <el-pagination
        v-if="total > pageSize"
        class="history-pagination"
        layout="prev, pager, next"
        :total="total"
        :page-size="pageSize"
        :current-page="page"
        :disabled="loadingAction === 'history'"
        @current-change="handlePageChange"
      />
    </div>

    <div class="history-detail-card">
      <PanelSkeleton v-if="loadingAction === 'history' && !selectedRecord" :rows="4" />

      <div
        v-else-if="!selectedRecord"
        class="history-empty history-empty-detail"
      >
        <strong>选择一条历史面试</strong>
        <p>你可以查看完整报告，也可以一键恢复到当前面试面板里继续复盘。</p>
      </div>

      <template v-else>
        <div class="history-detail-head">
          <div class="history-detail-title">
            <h2>{{ selectedRecord.role_name || "未命名岗位" }} · 面试复盘</h2>
            <p class="history-detail-meta">
              <span>时间：{{ formatDate(selectedRecord.created_at) }}</span>
              <span v-if="roundsText">{{ roundsText }}</span>
              <span>{{ resumeLabel }}</span>
            </p>
          </div>
          <div class="history-detail-score">
            <div class="history-detail-score-value">
              <b>{{ formatScoreValue(selectedRecord.score) }}</b>
              <span>/100</span>
            </div>
            <em>综合得分</em>
          </div>
        </div>

        <section v-if="performanceBars.length" class="history-dimensions">
          <h3>答题表现</h3>
          <ul class="history-dimension-list">
            <li v-for="item in performanceBars" :key="item.label">
              <span>{{ item.label }}</span>
              <div class="history-dimension-track">
                <i :style="{ width: `${item.value}%` }" />
              </div>
              <b>{{ item.value }}</b>
            </li>
          </ul>
        </section>

        <section class="history-summary">
          <h3>面试摘要</h3>
          <p>{{ reportSummary }}</p>
          <div class="history-tags-row">
            <span class="history-tag strong">{{
              scoreLabel(selectedRecord.score)
            }}</span>
            <span class="history-tag">{{
              selectedRecord.role_name || "未命名岗位"
            }}</span>
            <span class="history-tag">
              {{ selectedRecord.report_file ? "报告已生成" : "暂无报告文件" }}
            </span>
          </div>
        </section>

        <div class="history-detail-actions">
          <a
            v-if="selectedRecord.report_file"
            class="primary-button history-download-button"
            :href="
              apiUrl(`/api/history/interviews/${selectedRecord.id}/download`)
            "
            download
          >
            下载完整报告
          </a>
          <button
            class="ghost-button history-restore-button"
            type="button"
            :disabled="Boolean(loadingAction) || isTyping"
            @click="confirmRestore(selectedRecord.id)"
          >
            恢复到当前会话
          </button>
        </div>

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
import { computed, ref } from "vue";
import { ElMessageBox } from "element-plus";
import { Search } from "@element-plus/icons-vue";
import { apiUrl } from "../api/client.js";
import ChatHistory from "./ChatHistory.vue";
import PanelSkeleton from "./PanelSkeleton.vue";

const props = defineProps({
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
  total: { type: Number, default: 0 },
  page: { type: Number, default: 1 },
  pageSize: { type: Number, default: 10 },
});

// 这是一个典型的“主从视图”：
// 左侧是记录列表，右侧是当前记录详情。
const emit = defineEmits(["refresh-history", "open-record", "restore-record", "change-page"]);

/**
 * 把 Element Plus 分页组件的页码变化透传给上层视图。
 * @param {number} nextPage 目标页码
 * @returns {void}
 */
const handlePageChange = (nextPage) => emit("change-page", nextPage);

const keyword = ref("");

/** @param {string} value 时间字符串 @returns {string} 本地时间 */
const formatDate = (value) => {
  if (!value) return "时间未知";
  const timestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(
    value,
  )
    ? `${value}Z`
    : value;
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return value;
  const pad = (part) => String(part).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

/** @param {number|null} score 面试得分 @returns {string} 得分数值 */
const formatScoreValue = (score) =>
  score == null ? "—" : String(Math.round(Number(score)));

/** @param {number|null} score 面试得分 @returns {string} 得分档位标签 */
const scoreLabel = (score) => {
  if (score == null) return "未评分";
  const value = Number(score);
  if (value >= 80) return "推荐";
  if (value >= 60) return "合格";
  return "待提升";
};

// 搜索只过滤当前已加载的记录，不会额外请求后端。
const filteredRecords = computed(() => {
  const value = keyword.value.trim().toLowerCase();
  if (!value) return props.records;
  return props.records.filter((record) =>
    [record.role_name, record.resume_filename, scoreLabel(record.score)]
      .filter(Boolean)
      .some((text) => String(text).toLowerCase().includes(value)),
  );
});

// 优先使用后端保存的每轮评分，没有时退回评估明细。
const performanceBars = computed(() => {
  const state = props.selectedRecord?.interview_state || {};
  const scores =
    Array.isArray(state.answer_scores) && state.answer_scores.length
      ? state.answer_scores
      : (state.multi_agent?.evaluations || []).map((item) => item?.score);
  const values = scores
    .map((item) => Number(item))
    .filter((item) => Number.isFinite(item));
  if (!values.length) return [];
  const start = Math.max(0, values.length - 6);
  return values.slice(start).map((value, index) => ({
    label: `第 ${start + index + 1} 轮`,
    value: Math.max(
      0,
      Math.min(100, Math.round(value <= 1 ? value * 100 : value)),
    ),
  }));
});

const resumeLabel = computed(() => {
  const filename = props.selectedRecord?.resume_filename;
  return filename ? `简历：${filename}` : "未上传简历";
});

const roundsText = computed(() => {
  const messages = props.selectedRecord?.history || [];
  const count = messages.filter((item) => item?.role === "user").length;
  return count ? `${count} 轮问答` : "";
});

const reportSummary = computed(() => {
  const text = String(props.selectedRecord?.report_text || "").trim();
  if (!text) return "暂无报告摘要，可以下载完整报告查看。";
  return text.length > 180 ? `${text.slice(0, 180)}…` : text;
});

/** @param {string} recordId 历史面试 ID @returns {Promise<void>} */
const confirmRestore = async (recordId) => {
  try {
    await ElMessageBox.confirm(
      "恢复后会替换当前会话的面试内容，确定继续吗？",
      "恢复历史面试",
      {
        confirmButtonText: "确认恢复",
        cancelButtonText: "取消",
        type: "warning",
      },
    );
  } catch {
    return;
  }
  emit("restore-record", recordId);
};
</script>
