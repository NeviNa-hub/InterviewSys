<template>
  <div v-if="tasks.length" class="platform-table-wrap">
    <table class="platform-table">
      <thead>
        <tr>
          <th>候选人</th>
          <th>岗位</th>
          <th>状态</th>
          <th>得分</th>
          <th>时间</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="task in tasks" :key="task.id">
          <td>{{ task.candidate_name || "-" }}</td>
          <td>{{ task.role_name || "-" }}</td>
          <td>
            <span :class="['run-status', `status-${task.status}`]">
              {{ statusLabel(task.status) }}
            </span>
          </td>
          <td>{{ task.score || 0 }}</td>
          <td>{{ formatDate(task.created_at) }}</td>
        </tr>
      </tbody>
    </table>
  </div>
  <div v-else class="platform-empty">暂无面试任务。</div>
</template>

<script setup>
import { formatDate, statusLabel } from "../utils/platform.js";

/**
 * 面试任务表格入参。
 * @property {Array} tasks 面试任务列表
 */
defineProps({
  tasks: { type: Array, default: () => [] },
});
</script>
