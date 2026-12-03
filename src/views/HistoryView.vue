<template>
  <HistoryPanel
    :records="records"
    :selected-record="selectedRecord"
    :loading-action="loadingAction"
    :is-typing="isTyping"
    :total="total"
    :page="page"
    :page-size="pageSize"
    @refresh-history="emit('refresh-history')"
    @open-record="emit('open-record', $event)"
    @restore-record="emit('restore-record', $event)"
    @change-page="emit('change-page', $event)"
  />
</template>

<script setup>
import HistoryPanel from "../components/HistoryPanel.vue";

defineProps({
  records: { type: Array, default: () => [] },
  selectedRecord: { type: Object, default: null },
  loadingAction: { type: String, default: "" },
  isTyping: { type: Boolean, default: false },
  total: { type: Number, default: 0 },
  page: { type: Number, default: 1 },
  pageSize: { type: Number, default: 10 },
});

// 当前 view 自己不写业务逻辑，主要负责把事件继续往上透传。
const emit = defineEmits([
  "refresh-history",
  "open-record",
  "restore-record",
  "change-page",
]);
</script>
