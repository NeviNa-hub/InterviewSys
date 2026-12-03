import request, { apiUrl, streamRequest } from "../utils/request.js";

// 简历解析、面试启停与报告生成耗时较长，单独放宽超时。
const LONG_REQUEST_TIMEOUT_MS = 300000;

/**
 * 保存 LangSmith 调试配置。
 * @param {Object} data 开关、API Key 与项目名
 * @returns {Promise<Object>} 保存后的配置状态
 */
export const saveLangsmithConfig = (data) => {
  return request({ url: "/api/langsmith/config", method: "post", data });
};

/**
 * 上传并解析简历。
 * @param {File} file 简历文件
 * @param {boolean} saveAsDefault 是否同时设为项目默认简历
 * @returns {Promise<Object>} 更新后的候选状态与工作区
 */
export const uploadResume = (file, saveAsDefault) => {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("save_as_default", saveAsDefault ? "true" : "false");
  return request({ url: "/api/resume/upload", method: "post", data: formData, timeout: LONG_REQUEST_TIMEOUT_MS });
};

/**
 * 清除项目默认简历或会话覆盖简历。
 * @param {string} scope 清除范围：project 或 conversation
 * @returns {Promise<Object>} 更新后的候选状态与工作区
 */
export const clearResume = (scope) => {
  return request({ url: "/api/resume/clear", method: "post", data: { scope } });
};

// 清空当前会话的问答历史
export const clearQaHistory = () => {
  return request({ url: "/api/qa/clear", method: "post", data: {} });
};

// 加载当前激活会话的候选状态
export const loadCandidate = () => {
  return request({ url: "/api/candidate/load", method: "post", data: {} });
};

/**
 * 启动面试后台任务，同时提交本轮选择的主题模式。
 * @param {string} role 目标岗位
 * @param {string} themeMode 主题模式
 * @returns {Promise<Object>} 任务状态，含 run_id
 */
export const startInterview = (role, themeMode) => {
  return request({
    url: "/api/interview/start",
    method: "post",
    data: { role, theme_mode: themeMode },
    timeout: LONG_REQUEST_TIMEOUT_MS,
  });
};

/**
 * 查询面试启动任务状态。
 * @param {string} runId 后台任务 ID
 * @returns {Promise<Object>} 任务状态，完成时含候选状态
 */
export const fetchInterviewStartStatus = (runId) => {
  return request({ url: "/api/interview/start/status", method: "get", params: { run_id: runId } });
};

// 结束当前面试
export const endInterview = () => {
  return request({ url: "/api/interview/end", method: "post", data: {}, timeout: LONG_REQUEST_TIMEOUT_MS });
};

// 提交面试报告生成任务
export const generateInterviewReport = () => {
  return request({ url: "/api/interview/report", method: "post", data: {}, timeout: LONG_REQUEST_TIMEOUT_MS });
};

/**
 * 查询面试报告生成任务状态。
 * @param {string} runId 后台任务 ID
 * @returns {Promise<Object>} 任务状态，完成时含候选状态
 */
export const fetchInterviewReportStatus = (runId) => {
  return request({ url: "/api/interview/report/status", method: "get", params: { run_id: runId } });
};

/**
 * 断线后恢复已完成的面试流式结果。
 * @param {string} runId 流式任务 ID
 * @returns {Promise<Object>} 恢复结果，含候选状态与引用证据
 */
export const recoverInterviewRun = (runId) => {
  return request({ url: `/api/interview/runs/${runId}/recover`, method: "post" });
};

/**
 * 发起问答流式请求。
 * @param {Object} data 消息内容与动作
 * @param {AbortSignal} signal 停止信号
 * @returns {Promise<Response>} 流式响应
 */
export const streamQaChat = (data, signal) => {
  return streamRequest("/api/qa/chat/stream", data, signal);
};

/**
 * 发起面试消息流式请求。
 * @param {Object} data 消息内容与动作
 * @param {AbortSignal} signal 停止信号
 * @returns {Promise<Response>} 流式响应
 */
export const streamInterviewChat = (data, signal) => {
  return streamRequest("/api/interview/message/stream", data, signal);
};

// 最新面试报告下载地址
export const interviewReportDownloadUrl = () => {
  return apiUrl("/api/interview/report/download");
};
