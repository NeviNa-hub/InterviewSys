// 历史面试页面共用的展示格式化工具：时间、得分与档位文案。

/**
 * 把后端时间字符串转换成历史页统一的本地时间文案。
 * 后端返回不带时区的 ISO 字符串时按 UTC 解析，再转成本地时间展示。
 * @param {string} value 时间字符串
 * @returns {string} 本地时间文案
 */
export const formatDate = (value) => {
  if (!value) return "时间未知";
  const timestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(
    value,
  )
    ? `${value}Z`
    : value;
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return value;
  const pad = (part) => String(part).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate(),
  )} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

/**
 * 把面试得分格式化成整数字符串，缺省显示占位符。
 * @param {number|null} score 面试得分
 * @returns {string} 得分文案
 */
export const formatScoreValue = (score) =>
  score == null ? "—" : String(Math.round(Number(score)));

/**
 * 把面试得分转换成档位标签。
 * @param {number|null} score 面试得分
 * @returns {string} 推荐 / 合格 / 待提升 / 未评分
 */
export const scoreLabel = (score) => {
  if (score == null) return "未评分";
  const value = Number(score);
  if (value >= 80) return "推荐";
  if (value >= 60) return "合格";
  return "待提升";
};
