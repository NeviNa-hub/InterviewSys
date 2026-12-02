<template>
  <button class="sidebar-action-button full" @click="openLibrary">
    管理知识库
  </button>
  <Teleport to="body">
    <dialog
      ref="dialog"
      class="library-dialog"
      aria-label="知识库管理"
      v-loading="!!busy"
      :element-loading-text="busy"
      element-loading-background="rgba(255, 255, 255, 0.75)"
    >
      <header>
        <h2>知识库</h2>
        <button
          class="library-close-btn"
          aria-label="关闭"
          @click="dialog.close()"
        >
          <Close />
        </button>
      </header>
      <form @submit.prevent="createFolder">
        <input
          v-model.trim="folderName"
          maxlength="120"
          placeholder="新文件夹名称"
          aria-label="新文件夹名称"
        />
        <button :disabled="busy || !folderName">新建文件夹</button>
      </form>
      <label
        >文件夹
        <select
          v-model="folder"
          :disabled="!!busy"
          @change="
            preview = null;
            search = '';
          "
        >
          <option v-for="item in folders" :key="item.id" :value="item.id">
            {{ item.name }}
          </option>
        </select>
      </label>
      <button v-if="folder" :disabled="!!busy" @click="removeFolder">
        删除空文件夹
      </button>
      <label>
        添加文件
        <input
          type="file"
          multiple
          accept=".pdf,.docx,.md,.txt"
          :disabled="busy"
          @change="upload"
        />
      </label>
      <input
        type="search"
        v-model.trim="search"
        placeholder="搜索当前文件夹中的文件"
        aria-label="搜索文件"
      />
      <p v-if="notice" role="status" class="library-notice">{{ notice }}</p>
      <ul>
        <li v-for="item in visible" :key="item.id">
          <span>{{ item.name }}</span>
          <button :disabled="!!busy" @click="view(item)">查看</button>
          <button :disabled="!!busy" @click="remove(item)">删除</button>
        </li>
      </ul>
      <p v-if="!visible.length">
        {{ search ? "没有匹配的文件" : "当前文件夹暂无文件" }}
      </p>
      <section v-if="preview">
        <h3>{{ preview.name }}</h3>
        <pre>{{ preview.text }}</pre>
        <a
          :href="apiUrl('/api/knowledge/files/' + preview.id + '/download')"
          download
        >
          下载原文件
        </a>
      </section>
    </dialog>
  </Teleport>
</template>

<script setup>
import { Close } from "@element-plus/icons-vue";
import { computed, ref } from "vue";
import { ElMessageBox } from "element-plus";
import { apiDelete, apiGet, apiPost, apiUrl } from "../api/client.js";

const dialog = ref(null),
  folders = ref([]),
  files = ref([]),
  folder = ref(0);
const folderName = ref(""),
  search = ref(""),
  preview = ref(null),
  notice = ref(""),
  busy = ref("");
const visible = computed(() =>
  files.value.filter(
    (item) =>
      item.folder === folder.value &&
      item.name.toLowerCase().includes(search.value.toLowerCase()),
  ),
);

async function reload() {
  const data = await apiGet("/api/knowledge/library");
  folders.value = data.folders;
  files.value = data.files;
}
async function perform(label, action) {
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
}
function openLibrary() {
  dialog.value.showModal();
  perform("正在读取知识库…", reload);
}
function createFolder() {
  perform("正在创建…", async () => {
    const created = await apiPost("/api/knowledge/folders", {
      name: folderName.value,
    });
    await reload();
    folder.value = created.id;
    folderName.value = search.value = "";
    preview.value = null;
    notice.value = "文件夹已创建";
  });
}
async function removeFolder() {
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
    await apiDelete("/api/knowledge/folders/" + folder.value);
    folder.value = 0;
    preview.value = null;
    await reload();
    notice.value = "文件夹已删除";
  });
}
function upload(event) {
  const selected = Array.from(event.target.files);
  event.target.value = "";
  if (!selected.length) return;
  const target = folder.value;
  perform("正在上传并建立索引…", async () => {
    const form = new FormData();
    selected.forEach((file) => form.append("files", file));
    try {
      const data = await apiPost(
        "/api/knowledge/import?folder=" + target,
        form,
        { timeout: 0 },
      );
      search.value = "";
      notice.value = "已导入 " + data.count + " 个文件";
    } finally {
      await reload();
    }
  });
}
function view(item) {
  perform("正在读取文件…", async () => {
    preview.value = null;
    preview.value = {
      ...(await apiGet("/api/knowledge/files/" + item.id)),
      id: item.id,
    };
  });
}
async function remove(item) {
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
    await apiDelete("/api/knowledge/files/" + item.id);
    if (preview.value?.id === item.id) preview.value = null;
    await reload();
    notice.value = "文件已删除";
  });
}
</script>

<style scoped>
.library-dialog {
  box-sizing: border-box;
  width: min(650px, 94vw);
  max-height: 85dvh;
  overflow: auto;
  border: 1px solid #ddd;
  border-radius: 16px;
  padding: 24px;
  color: #171717;
}
.library-dialog::backdrop {
  background: rgb(0 0 0 / 35%);
}
header,
form,
li,
label {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 12px;
}
header,
li {
  justify-content: space-between;
}
.library-close-btn {
  width: 32px;
  height: 32px;
  border: 1px solid #e2e8ef;
  border-radius: 8px;
  background: #fff;
  color: #5a6e85;
  padding: 0;
  display: grid;
  place-items: center;
  cursor: pointer;
  transition:
    color 0.14s ease,
    border-color 0.14s ease,
    background 0.14s ease;
}
.library-close-btn svg {
  width: 16px;
  height: 16px;
}
.library-close-btn:hover {
  color: #c0392b;
  border-color: #f3b7b0;
  background: #fff5f4;
}
h2,
h3,
p {
  margin: 0 0 12px;
}
.library-notice {
  padding: 6px 10px;
  border-radius: 6px;
  font-size: 0.82rem;
  color: #2b6fb0;
  background: #eef5fc;
}
input,
button,
select {
  min-width: 0;
  font: inherit;
  border: 1px solid #ccc;
  border-radius: 7px;
  padding: 7px 10px;
  background: white;
  color: #171717;
}
button {
  cursor: pointer;
}
button:disabled {
  opacity: 0.5;
}
ul {
  padding: 0;
}
li span,
form input {
  flex: 1;
  overflow-wrap: anywhere;
}
pre {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  max-height: 36vh;
  overflow: auto;
}
</style>
