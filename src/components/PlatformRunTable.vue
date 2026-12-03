<template>
  <div v-if="runs.length" class="platform-table-wrap">
    <table class="platform-table">
      <thead>
        <tr>
          <th>Run ID</th>
          <th>工作流</th>
          <th>状态</th>
          <th>当前节点</th>
          <th>耗时</th>
          <th>创建时间</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="run in runs" :key="run.run_id">
          <td><code>{{ shortId(run.run_id) }}</code></td>
          <td>{{ run.workflow || "-" }}</td>
          <td>
            <span :class="['run-status', `status-${run.status}`]">
              {{ statusLabel(run.status) }}
            </span>
          </td>
          <td>{{ run.current_node || "-" }}</td>
          <td>{{ run.latency_ms || 0 }} ms</td>
          <td>{{ formatDate(run.created_at) }}</td>
        </tr>
      </tbody>
    </table>
  </div>
  <div v-else class="platform-empty">暂无 Agent 运行记录。</div>
</template>

<script setup>
import { formatDate, shortId, statusLabel } from "../utils/platform.js";

/**
 * Agent 运行记录表格入参。
 * @property {Array} runs 运行记录
 */
defineProps({
  runs: { type: Array, default: () => [] },
});
</script>
