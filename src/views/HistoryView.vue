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
          v-model.trim="searchText"
          type="search"
          placeholder="搜索岗位 / 简历 / 标签"
          @input="handleSearchInput"
          @keyup.enter="emitSearch"
        />
      </label>

      <PanelSkeleton
        v-if="loadingAction === 'history' && !records.length"
        :rows="3"
        compact
      />

      <div v-else-if="!records.length" class="history-empty">
        <strong>{{ keyword ? "没有匹配的记录" : "还没有历史面试记录" }}</strong>
        <p v-if="keyword">换一个岗位名、简历文件名或标签关键词再试试。</p>
        <p v-else>模拟面试结束时会自动归档到这里，生成报告后可在详情里下载。</p>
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
            <span class="history-item-score">
              <b>{{ formatScoreValue(record.score) }}</b>
              <em>/100</em>
            </span>
          </div>
          <div class="history-item-tags">
            <span class="history-tag strong">{{ scoreLabel(record.score) }}</span>
            <span class="history-tag">
              {{ record.resume_filename ? "已上传简历" : "未上传简历" }}
            </span>
            <span v-if="record.report_file" class="history-tag">
              报告已生成
            </span>
            <span v-else class="history-tag">未生成报告</span>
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

    <HistoryRecordDetail
      :record="selectedRecord"
      :loading="loadingAction === 'history'"
    />
  </section>
</template>

<script setup>
import { onBeforeUnmount, ref, watch } from "vue";
import { Search } from "@element-plus/icons-vue";
import HistoryRecordDetail from "../components/HistoryRecordDetail.vue";
import PanelSkeleton from "../components/PanelSkeleton.vue";
import { formatDate, formatScoreValue, scoreLabel } from "../utils/history.js";

/**
 * 历史面试页面入参。
 * @property {Array} records 当前页历史记录（已由后端按关键词过滤）
 * @property {Object|null} selectedRecord 当前选中的记录详情
 * @property {string} loadingAction 当前加载动作标识
 * @property {boolean} isTyping 是否有进行中的生成任务
 * @property {number} total 记录总数
 * @property {number} page 当前页码
 * @property {number} pageSize 每页条数
 * @property {string} keyword 当前生效的搜索关键词
 */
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
  keyword: { type: String, default: "" },
});

// 这是一个典型的“主从视图”：
// 左侧是记录列表，右侧是当前记录详情。
const emit = defineEmits([
  "refresh-history",
  "open-record",
  "change-page",
  "search",
]);

/**
 * 把 Element Plus 分页组件的页码变化透传给上层视图。
 * @param {number} nextPage 目标页码
 * @returns {void}
 */
const handlePageChange = (nextPage) => emit("change-page", nextPage);

// 搜索输入保留本地副本，输入停顿后把关键词交给上级调用后端查询。
const searchText = ref(props.keyword);
let searchTimer = null;

/**
 * 立即把当前输入作为关键词发起搜索。
 * @returns {void}
 */
const emitSearch = () => {
  window.clearTimeout(searchTimer);
  emit("search", searchText.value);
};

/**
 * 输入时做轻量防抖，避免每敲一个字都请求后端。
 * @returns {void}
 */
const handleSearchInput = () => {
  window.clearTimeout(searchTimer);
  searchTimer = window.setTimeout(emitSearch, 350);
};

// 后端同步的关键词变化时（例如退出登录重置），输入框跟随更新。
watch(
  () => props.keyword,
  (value) => {
    searchText.value = value;
  },
);

onBeforeUnmount(() => {
  window.clearTimeout(searchTimer);
});
</script>
