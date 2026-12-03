import request from "../utils/request.js";

// 获取后台总览指标
export const fetchPlatformDashboard = () => {
  return request({ url: "/api/platform/dashboard", method: "get" });
};

// 获取后台图表数据
export const fetchPlatformCharts = () => {
  return request({ url: "/api/platform/charts", method: "get" });
};

// 获取后台用户列表
export const fetchPlatformUsers = () => {
  return request({ url: "/api/platform/users", method: "get" });
};

// 获取后台组织列表
export const fetchPlatformOrganizations = () => {
  return request({ url: "/api/platform/organizations", method: "get" });
};

// 获取 Agent 运行记录
export const fetchPlatformAgentRuns = () => {
  return request({ url: "/api/platform/agent-runs", method: "get" });
};

// 获取评测指标
export const fetchPlatformEvaluations = () => {
  return request({ url: "/api/platform/evaluations", method: "get" });
};

// 获取后台配置数据
export const fetchPlatformConfiguration = () => {
  return request({ url: "/api/platform/configuration", method: "get" });
};

// 获取面试任务列表
export const fetchPlatformInterviewTasks = () => {
  return request({ url: "/api/platform/interview-tasks", method: "get" });
};

// 获取报告列表
export const fetchPlatformReports = () => {
  return request({ url: "/api/platform/reports", method: "get" });
};

/**
 * 取消后台 Agent 运行任务。
 * @param {string} runId 运行任务 ID
 * @returns {Promise<Object>} 操作结果
 */
export const cancelAgentRun = (runId) => {
  return request({ url: `/api/platform/agent-runs/${runId}/cancel`, method: "post" });
};

/**
 * 新建组织。
 * @param {string} name 组织名称
 * @returns {Promise<Object>} 操作结果
 */
export const createPlatformOrganization = (name) => {
  return request({ url: "/api/platform/organizations", method: "post", data: { name } });
};

/**
 * 更新用户角色与所属组织。
 * @param {number} userId 用户 ID
 * @param {string} role 角色
 * @param {number} [organizationId] 组织 ID，不传表示不调整
 * @returns {Promise<Object>} 操作结果
 */
export const updatePlatformUserRole = (userId, role, organizationId) => {
  return request({ url: `/api/platform/users/${userId}/role`, method: "put", data: { role, organization_id: organizationId } });
};

/**
 * 新建岗位模板。
 * @param {Object} data 模板内容
 * @returns {Promise<Object>} 操作结果
 */
export const createPlatformTemplate = (data) => {
  return request({ url: "/api/platform/templates", method: "post", data });
};

/**
 * 新建题库问题。
 * @param {Object} data 问题内容
 * @returns {Promise<Object>} 操作结果
 */
export const createPlatformQuestion = (data) => {
  return request({ url: "/api/platform/questions", method: "post", data });
};

/**
 * 新建 Prompt 版本。
 * @param {Object} data Prompt 内容
 * @returns {Promise<Object>} 操作结果
 */
export const createPlatformPrompt = (data) => {
  return request({ url: "/api/platform/prompts", method: "post", data });
};
