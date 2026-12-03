import axios from "axios";

// 支持通过 VITE_APP_API_BASE_URL 指向独立后端；演示模式固定走同源，由 mock 中间件拦截 /api。
const envApiBase = import.meta.env.VITE_INTERVIEW_DEMO
  ? ""
  : import.meta.env.VITE_APP_API_BASE_URL || "";
const API_BASE = String(envApiBase).replace(/\/$/, "");

// 登录态存放在后端 HttpOnly Cookie 中，跨端口请求时也必须携带。
const service = axios.create({
  baseURL: API_BASE,
  timeout: 20000,
  withCredentials: true,
});

// 会话失效时的全局处理器：由 composable 注入，统一退回登录页。
let unauthorizedHandler = null;

/**
 * 注册 401（未登录/会话过期）的全局处理函数。
 * @param {() => void} handler 会话失效时的处理逻辑
 * @returns {void}
 */
export const setUnauthorizedHandler = (handler) => {
  unauthorizedHandler = handler;
};

/**
 * 把 FastAPI 的 detail 字段归一化为可直接展示的文案。
 * @param {*} detail 后端返回的 detail 字段
 * @returns {string} 可直接展示的错误文案，无法识别时返回空字符串
 */
const normalizeDetail = (detail) => {
  if (typeof detail === "string" && detail.trim()) {
    return detail;
  }
  if (Array.isArray(detail)) {
    const messages = detail
      .map((item) => (typeof item === "string" ? item : item?.msg))
      .filter(Boolean);
    if (messages.length) {
      return messages.join("；");
    }
  }
  if (detail && typeof detail === "object" && typeof detail.msg === "string") {
    return detail.msg;
  }
  return "";
};

service.interceptors.response.use(
  (response) => response.data,
  (error) => {
    if (error?.response?.status === 401) {
      unauthorizedHandler?.();
    }
    const detail = normalizeDetail(error?.response?.data?.detail);
    throw new Error(detail || error.message || "请求失败，请稍后重试。");
  },
);

/**
 * 拼接接口完整地址，供下载链接等浏览器直接访问的场景使用。
 * @param {string} path 接口路径
 * @returns {string} 完整地址
 */
export const apiUrl = (path) => `${API_BASE}${path}`;

/**
 * 发起 NDJSON 流式请求；axios 无法逐段读取响应，这里保留 fetch 实现。
 * @param {string} path 接口路径
 * @param {Object} data 请求体
 * @param {AbortSignal} signal 停止信号
 * @returns {Promise<Response>} 流式响应
 */
export const streamRequest = async (path, data, signal) => {
  const response = await fetch(apiUrl(path), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    credentials: "include",
    body: JSON.stringify(data),
    signal,
  });

  if (!response.ok) {
    if (response.status === 401) {
      unauthorizedHandler?.();
    }
    const result = await response.json().catch(() => ({}));
    const detail = normalizeDetail(result?.detail);
    throw new Error(detail || "流式请求失败，请稍后重试。");
  }

  return response;
};

export default service;
