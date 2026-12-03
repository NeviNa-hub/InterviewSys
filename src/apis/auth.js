import request from "../utils/request.js";

// 获取首屏初始化数据
export const fetchBootstrap = () => {
  return request({ url: "/api/bootstrap", method: "get" });
};

// 获取岗位配置选项
export const fetchRoleOptions = () => {
  return request({ url: "/api/roles", method: "get" });
};

/**
 * 登录。
 * @param {Object} data 账号与密码
 * @returns {Promise<Object>} 登录后的整包应用状态
 */
export const login = (data) => {
  return request({ url: "/api/auth/login", method: "post", data });
};

/**
 * 注册并直接进入登录态。
 * @param {Object} data 用户名、账号与密码
 * @returns {Promise<Object>} 注册后的整包应用状态
 */
export const register = (data) => {
  return request({ url: "/api/auth/register", method: "post", data });
};

// 退出登录
export const logout = () => {
  return request({ url: "/api/auth/logout", method: "post" });
};
