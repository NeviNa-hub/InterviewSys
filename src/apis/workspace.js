import request from "../utils/request.js";

/**
 * 更新新手引导完成状态。
 * @param {boolean} completed 是否已完成引导
 * @returns {Promise<Object>} 最新整包应用状态
 */
export const completeOnboarding = (completed) => {
  return request({ url: "/api/workspace/onboarding", method: "post", data: { completed } });
};

/**
 * 在指定模式下创建项目。
 * @param {Object} data 项目名称、模式与岗位信息
 * @returns {Promise<Object>} 最新整包应用状态
 */
export const createProject = (data) => {
  return request({ url: "/api/workspace/projects", method: "post", data });
};

/**
 * 更新项目名称与岗位信息。
 * @param {string} projectId 项目 ID
 * @param {Object} data 项目名称与岗位信息
 * @returns {Promise<Object>} 最新整包应用状态
 */
export const updateProject = (projectId, data) => {
  return request({ url: `/api/workspace/projects/${projectId}`, method: "put", data });
};

/**
 * 激活项目。
 * @param {string} projectId 项目 ID
 * @returns {Promise<Object>} 最新整包应用状态
 */
export const activateProject = (projectId) => {
  return request({ url: `/api/workspace/projects/${projectId}/activate`, method: "post" });
};

/**
 * 切换项目置顶状态。
 * @param {string} projectId 项目 ID
 * @returns {Promise<Object>} 最新整包应用状态
 */
export const pinProject = (projectId) => {
  return request({ url: `/api/workspace/projects/${projectId}/pin`, method: "post" });
};

/**
 * 删除项目。
 * @param {string} projectId 项目 ID
 * @returns {Promise<Object>} 最新整包应用状态
 */
export const deleteProject = (projectId) => {
  return request({ url: `/api/workspace/projects/${projectId}`, method: "delete" });
};

/**
 * 在项目下创建会话。
 * @param {string} projectId 项目 ID
 * @param {string} name 会话名称
 * @returns {Promise<Object>} 最新整包应用状态
 */
export const createConversation = (projectId, name) => {
  return request({ url: `/api/workspace/projects/${projectId}/conversations`, method: "post", data: { name } });
};

/**
 * 重命名会话。
 * @param {string} conversationId 会话 ID
 * @param {string} name 新会话名称
 * @returns {Promise<Object>} 最新整包应用状态
 */
export const updateConversation = (conversationId, name) => {
  return request({ url: `/api/workspace/conversations/${conversationId}`, method: "put", data: { name } });
};

/**
 * 激活会话。
 * @param {string} conversationId 会话 ID
 * @returns {Promise<Object>} 最新整包应用状态
 */
export const activateConversation = (conversationId) => {
  return request({ url: `/api/workspace/conversations/${conversationId}/activate`, method: "post" });
};

/**
 * 切换会话置顶状态。
 * @param {string} conversationId 会话 ID
 * @returns {Promise<Object>} 最新整包应用状态
 */
export const pinConversation = (conversationId) => {
  return request({ url: `/api/workspace/conversations/${conversationId}/pin`, method: "post" });
};

/**
 * 删除会话。
 * @param {string} conversationId 会话 ID
 * @returns {Promise<Object>} 最新整包应用状态
 */
export const deleteConversation = (conversationId) => {
  return request({ url: `/api/workspace/conversations/${conversationId}`, method: "delete" });
};

/**
 * 切换工作台模式并激活该模式最近使用的项目与会话。
 * @param {string} mode 目标模式：qa 或 interview
 * @returns {Promise<Object>} 最新整包应用状态
 */
export const activateWorkspaceMode = (mode) => {
  return request({ url: `/api/workspace/modes/${mode}/activate`, method: "post" });
};
