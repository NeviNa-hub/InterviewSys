// 后台页面共用的展示格式化工具：状态、角色、时间与评分的统一文案。

/**
 * 截取 Run ID 前 10 位，避免表格列过宽。
 * @param {string} value Run ID
 * @returns {string} 短 ID
 */
export const shortId = (value) => String(value || "").slice(0, 10);

/**
 * 把后端时间字符串转换成后台统一的本地时间文案。
 * @param {string} value 后端时间字符串
 * @returns {string} 本地时间文案
 */
export const formatDate = (value) =>
  value ? new Date(value).toLocaleString("zh-CN") : "-";

/**
 * 把 0~1 的评测分转换成百分比文案。
 * @param {number} value 评测分
 * @returns {string} 百分比文案
 */
export const formatScore = (value) =>
  `${Math.round(Number(value || 0) * 100)}%`;

/**
 * 把 Run 或面试任务状态转换成中文文案。
 * @param {string} status 状态枚举
 * @returns {string} 中文状态
 */
export const statusLabel = (status) =>
  ({ completed: "已完成", failed: "失败", running: "运行中", awaiting_report: "待生成报告", cancelled: "已取消" })[
    status
  ] ||
  status ||
  "-";

/**
 * 把难度枚举转换成中文文案。
 * @param {string} value easy/medium/hard
 * @returns {string} 难度中文
 */
export const difficultyLabel = (value) =>
  ({ easy: "简单", medium: "中等", hard: "困难" })[value] || value || "-";

/**
 * 把后端角色枚举转换成后台展示文案。
 * @param {string} role 用户角色
 * @returns {string} 角色中文名
 */
export const roleLabel = (role) =>
  ({ candidate: "候选人", interviewer: "企业面试官", admin: "平台管理员" })[
    role
  ] ||
  role ||
  "-";
