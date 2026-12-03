import request, { apiUrl } from "../utils/request.js";

// 读取知识库文件夹与文件列表
export const fetchKnowledgeLibrary = () => {
  return request({ url: "/api/knowledge/library", method: "get" });
};

/**
 * 新建知识库文件夹。
 * @param {string} name 文件夹名称
 * @returns {Promise<Object>} 新建的文件夹
 */
export const createKnowledgeFolder = (name) => {
  return request({ url: "/api/knowledge/folders", method: "post", data: { name } });
};

/**
 * 删除知识库文件夹。
 * @param {number} folderId 文件夹 ID
 * @returns {Promise<Object>} 操作结果
 */
export const deleteKnowledgeFolder = (folderId) => {
  return request({ url: `/api/knowledge/folders/${folderId}`, method: "delete" });
};

/**
 * 上传文件并建立知识库索引。
 * @param {number} folderId 目标文件夹 ID
 * @param {File[]} files 待上传文件列表
 * @returns {Promise<Object>} 导入结果，含导入数量
 */
export const importKnowledgeFiles = (folderId, files) => {
  const formData = new FormData();
  files.forEach((file) => formData.append("files", file));
  return request({ url: "/api/knowledge/import", method: "post", data: formData, params: { folder: folderId }, timeout: 0 });
};

/**
 * 读取知识库文件预览内容。
 * @param {number} fileId 文件 ID
 * @returns {Promise<Object>} 文件预览
 */
export const fetchKnowledgeFile = (fileId) => {
  return request({ url: `/api/knowledge/files/${fileId}`, method: "get" });
};

/**
 * 删除知识库文件及其索引。
 * @param {number} fileId 文件 ID
 * @returns {Promise<Object>} 操作结果
 */
export const deleteKnowledgeFile = (fileId) => {
  return request({ url: `/api/knowledge/files/${fileId}`, method: "delete" });
};

/**
 * 知识库文件原文件下载地址。
 * @param {number} fileId 文件 ID
 * @returns {string} 下载链接
 */
export const knowledgeFileDownloadUrl = (fileId) => {
  return apiUrl(`/api/knowledge/files/${fileId}/download`);
};
