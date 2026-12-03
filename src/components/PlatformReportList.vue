<template>
  <div v-if="reports.length" class="report-card-list">
    <article
      v-for="report in reports"
      :key="report.id"
      class="report-card-item"
    >
      <div>
        <strong>
          {{ report.candidate_name || "候选人" }} ·
          {{ report.role_name || "未命名岗位" }}
        </strong>
        <p>{{ formatDate(report.created_at) }}</p>
      </div>
      <span>{{ report.score || 0 }} 分</span>
      <small>{{ report.citation_count || 0 }} 条引用</small>
    </article>
  </div>
  <div v-else class="platform-empty">暂无报告。</div>
</template>

<script setup>
import { formatDate } from "../utils/platform.js";

/**
 * 面试报告列表入参。
 * @property {Array} reports 报告列表
 */
defineProps({
  reports: { type: Array, default: () => [] },
});
</script>
