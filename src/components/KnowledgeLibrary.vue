<template>
  <button class="sidebar-action-button full" @click="openLibrary">
    管理知识库
  </button>
  <el-dialog
    v-model="libraryVisible"
    class="app-dialog library-dialog"
    width="min(680px, 94vw)"
    :show-close="false"
    :close-on-click-modal="!busy"
    :close-on-press-escape="!busy"
    append-to-body
    align-center
    aria-label="知识库管理"
  >
    <template #header>
      <div class="dialog-header-row library-header">
        <div class="library-header-copy">
          <span class="el-dialog__title">知识库</span>
        </div>
        <button
          class="close-button"
          type="button"
          aria-label="关闭知识库"
          :disabled="!!busy"
          @click="closeLibrary"
        >
          <Close />
        </button>
      </div>
    </template>

    <!-- 加载遮罩必须挂在普通元素上，ElDialog 的根节点是 Teleport，指令会失效。 -->
    <div
      v-loading="!!busy"
      :element-loading-text="busy"
      element-loading-background="rgba(255, 255, 255, 0.75)"
      class="library-body"
    >
      <p v-if="notice" role="status" class="library-notice">{{ notice }}</p>

      <section class="library-section">
        <span class="library-label">新建文件夹</span>
        <form class="library-folder-form" @submit.prevent="createFolder">
          <el-input
            v-model.trim="folderName"
            size="large"
            maxlength="120"
            placeholder="输入文件夹名称"
            aria-label="新文件夹名称"
            :disabled="!!busy"
          />
          <el-button
            color="#111"
            size="large"
            native-type="submit"
            :loading="busy === '正在创建…'"
            :disabled="!!busy || !folderName"
          >
            新建
          </el-button>
        </form>
      </section>

      <section class="library-section">
        <div class="library-label-row">
          <span class="library-label">存放位置</span>
          <button
            v-if="folder"
            type="button"
            class="library-link-button"
            :disabled="!!busy"
            @click="removeFolder"
          >
            删除空文件夹
          </button>
        </div>
        <el-select
          v-model="folder"
          size="large"
          class="library-folder-select"
          aria-label="选择存放文件夹"
          :disabled="!!busy"
          @change="onFolderChange"
        >
          <el-option
            v-for="item in folders"
            :key="item.id"
            :label="item.name"
            :value="item.id"
          />
        </el-select>
      </section>

      <section class="library-section">
        <span class="library-label">上传资料</span>
        <div
          :class="[
            'library-dropzone',
            dragOver ? 'is-over' : '',
            busy ? 'is-busy' : '',
          ]"
          role="button"
          tabindex="0"
          aria-label="选择或拖拽文件上传"
          @click="pickFiles"
          @keydown.enter.prevent="pickFiles"
          @keydown.space.prevent="pickFiles"
          @dragover.prevent="handleDragOver"
          @dragleave.prevent="dragOver = false"
          @drop.prevent="handleDrop"
        >
          <strong>点击选择或拖拽文件到此处</strong>
          <span>支持 PDF、Word、Markdown、文本，单文件不超过 15MB</span>
        </div>
        <input
          ref="fileInputRef"
          class="library-file-input"
          type="file"
          multiple
          accept=".pdf,.docx,.md,.txt"
          @change="handlePick"
        />
        <div v-if="pendingFiles.length" class="library-pending-list">
          <div
            v-for="(item, index) in pendingFiles"
            :key="item.key"
            class="library-file-card"
          >
            <span class="library-file-icon"><Document /></span>
            <div class="library-file-info">
              <strong>{{ item.file.name }}</strong>
              <span>{{ formatFileSize(item.file.size) }}</span>
            </div>
            <button
              type="button"
              class="library-link-button"
              :disabled="!!busy"
              @click="removePending(index)"
            >
              移除
            </button>
          </div>
        </div>
        <p v-if="pendingFiles.length" class="library-pending-tip">
          点击「完成」后开始上传并建立索引。
        </p>
      </section>

      <section class="library-section">
        <span class="library-label">当前文件夹</span>
        <el-input
          v-model.trim="search"
          size="large"
          placeholder="搜索当前文件夹中的文件"
          aria-label="搜索文件"
          clearable
          :prefix-icon="Search"
        />
        <div v-if="visible.length" class="library-file-list">
          <div
            v-for="item in visible"
            :key="item.id"
            class="library-file-card is-clickable"
          >
            <button type="button" class="library-preview-button" :disabled="!!busy" @click="view(item)">
              <span class="library-file-icon"><Document /></span>
              <span class="library-file-info">
                <strong>{{ item.name }}</strong>
                <span>{{ formatFileSize(item.size) || "已索引" }}</span>
              </span>
            </button>
            <button
              type="button"
              class="library-link-button is-danger"
              :disabled="!!busy"
              @click.stop="remove(item)"
            >
              删除
            </button>
          </div>
        </div>
        <div v-else class="library-empty">
          <strong>{{ search ? "没有匹配的文件" : "暂无更多文件" }}</strong>
          <span>{{
            search
              ? "换一个关键词再试试。"
              : "上传的资料会显示在这里，可被面试提问引用。"
          }}</span>
        </div>
      </section>

      <section v-if="preview" class="library-preview">
        <div class="library-preview-head">
          <strong>{{ preview.name }}</strong>
          <div class="library-preview-actions">
            <a
              class="library-link-button"
              :href="knowledgeFileDownloadUrl(preview.id)"
              download
            >
              下载原文件
            </a>
            <button
              type="button"
              class="library-link-button"
              @click="preview = null"
            >
              关闭预览
            </button>
          </div>
        </div>
        <pre>{{ preview.text }}</pre>
      </section>
    </div>

    <template #footer>
      <div class="library-footer">
        <el-button
          size="large"
          class="library-cancel-button"
          :disabled="!!busy"
          @click="closeLibrary"
        >
          取消
        </el-button>
        <el-button
          color="#111"
          size="large"
          class="library-confirm-button"
          :loading="uploading"
          :disabled="!!busy && !uploading"
          @click="finish"
        >
          完成
        </el-button>
      </div>
    </template>
  </el-dialog>
</template>

<script setup>
import { Close, Document, Search } from "@element-plus/icons-vue";
import { computed, ref } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import {
  createKnowledgeFolder,
  deleteKnowledgeFile,
  deleteKnowledgeFolder,
  fetchKnowledgeFile,
  fetchKnowledgeLibrary,
  importKnowledgeFiles,
  knowledgeFileDownloadUrl,
} from "../apis/index.js";

const ALLOWED_SUFFIXES = [".pdf", ".docx", ".md", ".txt"];
const UPLOAD_BUSY_TEXT = "正在上传并建立索引…";

const libraryVisible = ref(false);
const folders = ref([]);
const files = ref([]);
const folder = ref(0);
const folderName = ref("");
const search = ref("");
const preview = ref(null);
const notice = ref("");
const busy = ref("");
const dragOver = ref(false);
const pendingFiles = ref([]);
const fileInputRef = ref(null);
let pendingSeq = 0;

const uploading = computed(() => busy.value === UPLOAD_BUSY_TEXT);
const visible = computed(() =>
  files.value.filter(
    (item) =>
      item.folder === folder.value &&
      item.name.toLowerCase().includes(search.value.toLowerCase()),
  ),
);

/**
 * 读取文件夹与文件列表；当前文件夹已被其它端删除时回退到默认文件夹。
 * @returns {Promise<void>}
 */
const reload = async () => {
  const data = await fetchKnowledgeLibrary();
  folders.value = data.folders;
  files.value = data.files;
  if (!folders.value.some((item) => item.id === folder.value)) {
    folder.value = 0;
  }
};

/**
 * 执行带忙碌状态的操作，失败信息写入弹窗内的提示条。
 * @param {string} label 加载遮罩文案
 * @param {() => Promise<void>} action 实际操作
 * @returns {Promise<void>}
 */
const perform = async (label, action) => {
  if (busy.value) return;
  busy.value = label;
  notice.value = "";
  try {
    await action();
  } catch (error) {
    notice.value = error.message;
  } finally {
    busy.value = "";
  }
};

/**
 * 把字节数格式化为 KB/MB 文案。
 * @param {number} bytes 文件大小，缺失或非法时返回空字符串
 * @returns {string} 大小文案
 */
const formatFileSize = (bytes) => {
  const value = Number(bytes);
  if (!Number.isFinite(value) || value <= 0) return "";
  if (value < 1024 * 1024) return `${Math.max(1, Math.round(value / 1024))} KB`;
  return `${(value / (1024 * 1024)).toFixed(1)} MB`;
};

/**
 * 打开知识库弹窗并重置待上传状态。
 * @returns {void}
 */
const openLibrary = () => {
  libraryVisible.value = true;
  folderName.value = "";
  pendingFiles.value = [];
  preview.value = null;
  notice.value = "";
  dragOver.value = false;
  search.value = "";
  perform("正在读取知识库…", reload);
};

/**
 * 关闭弹窗并丢弃未上传的文件选择。
 * @returns {void}
 */
const closeLibrary = () => {
  if (busy.value) return;
  pendingFiles.value = [];
  dragOver.value = false;
  libraryVisible.value = false;
};

/**
 * 切换存放位置后清空预览与搜索，避免展示上一个文件夹的内容。
 * @returns {void}
 */
const onFolderChange = () => {
  preview.value = null;
  search.value = "";
};

/**
 * 新建文件夹并自动切换到新文件夹。
 * @returns {void}
 */
const createFolder = () => {
  const name = folderName.value;
  if (!name || busy.value) return;
  perform("正在创建…", async () => {
    const created = await createKnowledgeFolder(name);
    folderName.value = "";
    search.value = "";
    preview.value = null;
    await reload();
    folder.value = created.id;
    notice.value = "文件夹已创建。";
  });
};

/**
 * 删除当前空文件夹，失败时由提示条展示后端原因。
 * @returns {Promise<void>}
 */
const removeFolder = async () => {
  if (!folder.value) return;
  try {
    await ElMessageBox.confirm("删除当前空文件夹？", "删除文件夹", {
      confirmButtonText: "确认删除",
      cancelButtonText: "取消",
      type: "warning",
    });
  } catch {
    return;
  }
  perform("正在删除文件夹…", async () => {
    await deleteKnowledgeFolder(folder.value);
    folder.value = 0;
    preview.value = null;
    await reload();
    notice.value = "文件夹已删除。";
  });
};

/**
 * 打开系统文件选择器。
 * @returns {void}
 */
const pickFiles = () => {
  if (busy.value) return;
  fileInputRef.value?.click();
};

/**
 * 校验并加入待上传列表；格式不支持的会被跳过并提示。
 * @param {File[]} selected 用户选择或拖入的文件
 * @returns {void}
 */
const addPendingFiles = (selected) => {
  if (busy.value || !selected.length) return;
  const skipped = [];
  selected.forEach((file) => {
    const dotIndex = file.name.lastIndexOf(".");
    const suffix = dotIndex >= 0 ? file.name.slice(dotIndex).toLowerCase() : "";
    if (!ALLOWED_SUFFIXES.includes(suffix)) {
      skipped.push(`${file.name}（格式不支持）`);
      return;
    }
    pendingFiles.value.push({
      key: `pending-${Date.now()}-${pendingSeq++}`,
      file,
    });
  });
  notice.value = skipped.length ? `已跳过：${skipped.join("、")}` : "";
};

/**
 * 文件选择框变化后加入待上传列表。
 * @param {Event} event 文件输入事件
 * @returns {void}
 */
const handlePick = (event) => {
  const selected = Array.from(event.target.files || []);
  event.target.value = "";
  addPendingFiles(selected);
};

/**
 * 拖拽经过上传区时高亮。
 * @returns {void}
 */
const handleDragOver = () => {
  if (!busy.value) dragOver.value = true;
};

/**
 * 拖拽释放后加入待上传列表。
 * @param {DragEvent} event 拖拽事件
 * @returns {void}
 */
const handleDrop = (event) => {
  dragOver.value = false;
  addPendingFiles(Array.from(event.dataTransfer?.files || []));
};

/**
 * 从待上传列表移除文件。
 * @param {number} index 待上传列表下标
 * @returns {void}
 */
const removePending = (index) => {
  pendingFiles.value.splice(index, 1);
};

/**
 * 点击「完成」：有待上传文件时先上传，成功后再关闭弹窗。
 * @returns {void}
 */
const finish = () => {
  if (busy.value) return;
  if (!pendingFiles.value.length) {
    closeLibrary();
    return;
  }
  const targetFolder = folder.value;
  perform(UPLOAD_BUSY_TEXT, async () => {
    const data = await importKnowledgeFiles(
      targetFolder,
      pendingFiles.value.map((item) => item.file),
    );
    pendingFiles.value = [];
    search.value = "";
    await reload();
    ElMessage.success(`已导入 ${data.count} 个文件。`);
    libraryVisible.value = false;
  });
};

/**
 * 读取文件预览文本。
 * @param {Object} item 文件摘要
 * @returns {void}
 */
const view = (item) => {
  perform("正在读取文件…", async () => {
    preview.value = null;
    preview.value = {
      ...(await fetchKnowledgeFile(item.id)),
      id: item.id,
    };
  });
};

/**
 * 删除知识库文件及其索引。
 * @param {Object} item 文件摘要
 * @returns {Promise<void>}
 */
const remove = async (item) => {
  try {
    await ElMessageBox.confirm(
      "删除文件「" + item.name + "」及其知识库索引？",
      "删除文件",
      {
        confirmButtonText: "确认删除",
        cancelButtonText: "取消",
        type: "warning",
      },
    );
  } catch {
    return;
  }
  perform("正在删除…", async () => {
    await deleteKnowledgeFile(item.id);
    if (preview.value?.id === item.id) preview.value = null;
    await reload();
    notice.value = "文件已删除。";
  });
};
</script>

<style scoped>
.library-dialog :deep(.el-dialog__header) {
  padding-bottom: 0.15rem;
  border-bottom: 0;
}

.library-dialog :deep(.el-dialog__body) {
  max-height: 68dvh;
  overflow: auto;
  padding-top: 0.75rem;
}

.library-header {
  align-items: flex-start;
}

.library-header-copy {
  display: grid;
  gap: 4px;
  min-width: 0;
}

.library-subtitle {
  margin: 0;
  color: #8a8a86;
  font-size: 0.82rem;
}

.library-body {
  display: grid;
  gap: 18px;
}

.library-notice {
  margin: 0;
  padding: 8px 12px;
  border-radius: 10px;
  background: #f3f3f1;
  color: #555;
  font-size: 0.8rem;
  line-height: 1.6;
}

.library-section {
  display: grid;
  gap: 10px;
}

.library-label {
  color: #171717;
  font-size: 0.86rem;
  font-weight: 600;
}

.library-label-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.library-folder-form {
  display: flex;
  gap: 10px;
}

.library-folder-form .el-input {
  flex: 1;
}

.library-folder-select {
  width: 100%;
}

.library-dialog :deep(.el-input__wrapper),
.library-dialog :deep(.el-select__wrapper) {
  border-radius: 10px;
  box-shadow: 0 0 0 1px #e3e3e0 inset;
  padding: 4px 12px;
}

.library-dialog :deep(.el-input__wrapper.is-focus),
.library-dialog :deep(.el-select__wrapper.is-focused) {
  box-shadow: 0 0 0 1px #111 inset;
}

.library-dropzone {
  display: grid;
  justify-items: center;
  gap: 6px;
  padding: 26px 16px;
  border: 1px dashed #d9d9d6;
  border-radius: 12px;
  background: #fafaf9;
  text-align: center;
  cursor: pointer;
  transition:
    border-color 0.16s ease,
    background 0.16s ease;
}

.library-dropzone:hover,
.library-dropzone.is-over {
  border-color: #111;
  background: #f3f3f1;
}

.library-dropzone.is-busy {
  opacity: 0.6;
  cursor: progress;
}

.library-dropzone strong {
  color: #171717;
  font-size: 0.9rem;
}

.library-dropzone span {
  color: #8a8a86;
  font-size: 0.78rem;
}

.library-file-input {
  display: none;
}

.library-pending-list,
.library-file-list {
  display: grid;
  gap: 8px;
}

.library-pending-tip {
  margin: 0;
  color: #9a9a95;
  font-size: 0.75rem;
}

.library-file-card {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 14px;
  border: 1px solid #ececea;
  border-radius: 12px;
  background: #fff;
}

.library-preview-button {
  display: flex;
  flex: 1;
  align-items: center;
  gap: 12px;
  min-width: 0;
  padding: 0;
  border: 0;
  background: transparent;
  text-align: left;
  cursor: pointer;
}

.library-file-card.is-clickable {
  transition:
    border-color 0.14s ease,
    background 0.14s ease;
}

.library-file-card.is-clickable:hover {
  border-color: #d4d4d1;
  background: #fcfcfb;
}

.library-file-icon {
  flex: none;
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  border-radius: 10px;
  background: #f3f3f1;
  color: #5c5c58;
}

.library-file-icon svg {
  width: 17px;
  height: 17px;
}

.library-file-info {
  flex: 1;
  min-width: 0;
  display: grid;
  gap: 2px;
}

.library-file-info strong {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  color: #171717;
  font-size: 0.88rem;
  font-weight: 600;
}

.library-file-info span {
  color: #9a9a95;
  font-size: 0.75rem;
}

.library-link-button {
  flex: none;
  padding: 4px 6px;
  border: 0;
  border-radius: 6px;
  background: none;
  color: #777;
  font: inherit;
  font-size: 0.8rem;
  line-height: 1.4;
  text-decoration: none;
  cursor: pointer;
  transition:
    color 0.14s ease,
    background 0.14s ease;
}

.library-link-button:hover {
  color: #111;
  background: #f3f3f1;
}

.library-link-button.is-danger:hover {
  color: #c0392b;
  background: #fdecea;
}

.library-link-button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.library-empty {
  display: grid;
  justify-items: center;
  gap: 6px;
  padding: 26px 16px;
  border-radius: 12px;
  background: #f7f7f5;
  text-align: center;
}

.library-empty strong {
  color: #171717;
  font-size: 0.9rem;
}

.library-empty span {
  color: #9a9a95;
  font-size: 0.78rem;
}

.library-preview {
  display: grid;
  gap: 10px;
  padding: 12px 14px;
  border: 1px solid #ececea;
  border-radius: 12px;
  background: #fff;
}

.library-preview-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.library-preview-head strong {
  min-width: 0;
  overflow-wrap: anywhere;
  font-size: 0.88rem;
}

.library-preview-actions {
  flex: none;
  display: flex;
  gap: 4px;
}

.library-preview pre {
  margin: 0;
  max-height: 32vh;
  overflow: auto;
  color: #444;
  font-size: 0.78rem;
  line-height: 1.7;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.library-footer {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}

.library-footer .el-button {
  min-width: 92px;
  border-radius: 10px;
}

.library-cancel-button {
  background: #f4f4f2;
  border-color: #f4f4f2;
  color: #171717;
}

.library-cancel-button:hover {
  background: #ececea;
  border-color: #ececea;
  color: #171717;
}
</style>
