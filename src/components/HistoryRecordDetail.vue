<template>
  <div class="history-detail-card">
    <PanelSkeleton v-if="loading && !record" :rows="4" />

    <div v-else-if="!record" class="history-empty history-empty-detail">
      <strong>选择一条历史面试</strong>
      <p>这里可以查看每场面试的得分、报告和完整对话记录。</p>
    </div>

    <template v-else>
      <div class="history-detail-head">
        <div class="history-detail-title">
          <h2>{{ record.role_name || "未命名岗位" }} · 面试复盘</h2>
          <p class="history-detail-meta">
            <span>时间：{{ formatDate(record.created_at) }}</span>
            <span v-if="roundsText">{{ roundsText }}</span>
            <span>{{ resumeLabel }}</span>
          </p>
        </div>
        <div class="history-detail-score">
          <div class="history-detail-score-value">
            <b>{{ formatScoreValue(record.score) }}</b>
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
          <span class="history-tag strong">{{ scoreLabel(record.score) }}</span>
          <span class="history-tag">{{
            record.role_name || "未命名岗位"
          }}</span>
          <span class="history-tag">
            {{ record.report_file ? "报告已生成" : "未生成报告" }}
          </span>
        </div>
      </section>

      <div v-if="record.report_file" class="history-detail-actions">
        <a
          class="primary-button history-download-button"
          :href="historyRecordDownloadUrl(record.id)"
          download
        >
          下载完整报告
        </a>
      </div>

      <!-- 历史详情和正常聊天区都复用 ChatHistory，
           说明这个组件已经被抽成了通用消息渲染层。 -->
      <h3 class="history-section-title">面试对话</h3>
      <ChatHistory
        v-if="record.history?.length"
        :key="record.id"
        :messages="record.history"
      />
      <p v-else class="history-item-meta">暂无对话记录</p>
    </template>
  </div>
</template>

<script setup>
import { computed } from "vue";
import { historyRecordDownloadUrl } from "../apis/index.js";
import ChatHistory from "./ChatHistory.vue";
import PanelSkeleton from "./PanelSkeleton.vue";
import { formatDate, formatScoreValue, scoreLabel } from "../utils/history.js";

/**
 * 历史面试详情面板入参。
 * @property {Object|null} record 当前选中的历史面试记录
 * @property {boolean} loading 历史列表是否正在加载
 */
const props = defineProps({
  record: { type: Object, default: null },
  loading: { type: Boolean, default: false },
});

// 优先使用后端保存的每轮评分，没有时退回评估明细。
const performanceBars = computed(() => {
  const state = props.record?.interview_state || {};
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
  const filename = props.record?.resume_filename;
  return filename ? `简历：${filename}` : "未上传简历";
});

const roundsText = computed(() => {
  const messages = props.record?.history || [];
  const count = messages.filter((item) => item?.role === "user").length;
  return count ? `${count} 轮问答` : "";
});

const reportSummary = computed(() => {
  const text = String(props.record?.report_text || "").trim();
  if (!text) return "本场面试结束归档后未生成报告，仅保留得分与对话记录。";
  return text.length > 180 ? `${text.slice(0, 180)}…` : text;
});
</script>
