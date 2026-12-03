import request, { apiUrl } from "../utils/request.js";

/**
 * 分页查询历史面试记录。
 * @param {Object} params 查询参数
 * @param {number} params.page 页码
 * @param {number} params.page_size 每页条数
 * @param {string} [params.keyword] 搜索关键词
 * @returns {Promise<Object>} 当前页记录与分页信息
 */
export const fetchHistoryRecords = (params) => {
  return request({ url: "/api/history/interviews", method: "get", params });
};

/**
 * 获取单条历史面试详情。
 * @param {number} recordId 历史记录 ID
 * @returns {Promise<Object>} 历史记录详情
 */
export const fetchHistoryRecord = (recordId) => {
  return request({ url: `/api/history/interviews/${recordId}`, method: "get" });
};

/**
 * 历史面试报告下载地址。
 * @param {number} recordId 历史记录 ID
 * @returns {string} 下载链接
 */
export const historyRecordDownloadUrl = (recordId) => {
  return apiUrl(`/api/history/interviews/${recordId}/download`);
};
