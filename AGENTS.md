# 前端开发约定

适用于 InterviewSys-frontend 主应用；Live2D-web 沿用自身配置。用户当次明确要求优先。

## 修改范围

- 开始前检查 `git status --short`，阅读目标文件、调用方和现有实现，保护已有改动。
- 只修改任务相关代码；新增依赖、接口变更、提交、推送和部署须有用户授权。
- 不明确的业务先核对现有实现与接口契约，影响产品行为的歧义再确认。

## 技术与目录

- 使用 Vue 3、JavaScript、Vite、Vue Router、Pinia、Axios、Element Plus、ECharts 和原生 CSS，依赖由 npm 管理。
- 页面放 `src/views`，组件放 `src/components`，领域接口放 `src/apis`，共享状态放 `src/stores`，业务交互和响应式逻辑放 `src/composables`，纯函数放 `src/utils`。
- 路由与 `App.vue` 的工作台模式保持同步；全局样式沿用 `src/styles.css`，导入使用现有相对路径。
- 行为一致且能降低复杂度时再抽公共能力；页面内部流程留在所属页面或业务组件。

## 写法与注释

- 组件用 PascalCase，方法用明确的 camelCase 动词命名，组合式函数用 `useXxx`，布尔值用 `is/has/can` 前缀，常量用 UPPER_SNAKE_CASE。
- 新增普通目录、模块和样式类用 kebab-case，公共组件目录可用 PascalCase；沿用现有路径。
- 独立方法统一用 `const` 箭头函数；调整旧方法时检查调用顺序、递归和导出，保持初始化行为正确。
- 导入按第三方、项目内模块分组。脚本按导入、Props/Emits、上下文、状态、派生值、方法、生命周期组织，以初始化依赖为准。
- 每个变量独立声明，解构可合并；方法间空一行，注释紧邻定义。模板换行时保持 `{{ ... }}` 完整。
- Props 标明类型、默认值及中文用途，每个属性定义占一行。具名业务、导出和复用方法有参数时写中文 JSDoc，注明参数和返回值；异步返回用 `Promise<类型>`。无参数方法用简短中文注释。
- 复杂权限、路由和恢复分支说明原因；交付前清理空 catch、调试代码和未使用变量。

## 组件与异步

- 页面管理列表、筛选、选择态和页面流程；业务弹窗、抽屉自行处理表单、校验、接口请求、加载和提示，成功后 emit 通知父页面更新数据。
- 展示组件用 props/emits 通信；Props 不直接修改，编辑表单使用本地草稿。同一操作只保留一个请求入口。
- Emits 显式声明；单值绑定用 `modelValue`，多字段用 `v-model:xxx`。派生值用 `computed`，列表用稳定主键，`v-if` 与 `v-for` 分开。
- 提交防重复，统一控制取消与关闭；失败保留输入并在当前弹窗显示错误，成功再关闭或进入下一步。
- 关闭、切换编辑对象时重置表单与提示；取消旧请求或校验请求代次，卸载时清理计时器和监听器。
- 选择先保存在前端，随最终操作提交；面试主题随开始请求的 `theme_mode` 保存。

## 接口与权限

- 通过 `src/apis/<领域>.js` 调用接口，统一导入 `src/utils/request.js` 的 request；业务子组件可直接使用领域接口。
- API 方法只组装 `url`、`method`、`data/params`，不加按 HTTP 动词拆分的封装。查询用 `params`，请求体用 `data`，上传用 FormData；后端要求空请求体时传 `{}`。
- 普通请求用 Axios；流式用 `streamRequest(path, data, signal)`；下载用 `apiUrl(path)`。统一鉴权处理保留在 request 层。
- Cookie 登录保留 `withCredentials` 和流式 `credentials: "include"`；刷新用 `/api/bootstrap` 恢复状态，权限由后端逐请求校验。
- 聊天采用 POST + NDJSON，正确处理跨块残行、取消、失败和运行恢复。
- 接口以实际后端路由核对 README；变更时同步调用方、领域 API 和后端文档。写法参考 `hlg-geo-frontend/src/apis`。

## 界面与安全

- 复用现有组件、CSS 变量和公共边距，适配小屏；图标按钮提供可识别名称。
- 弹窗用 `el-dialog`，确认用 `ElMessageBox`，常规按钮优先 `el-button`；危险操作二次确认。
- 用户内容默认文本插值，HTML 渲染前清洗；新窗口外链加 `rel="noopener noreferrer"`。
- 密钥、密码和会话标识不写入源码、日志、URL 或前端持久化存储。

## 验证与执行边界

- 数据库迁移、前后端构建由用户在服务器执行；后端由用户在服务器运行，本地只启动前端 dev server 联调。
- 模拟模式使用独立 HTTP 接口；真实联调通过 `dev:server` 和 `INTERVIEW_API_TARGET`，部署与下载沿用统一 API 基址。
- 修改后执行相关代码检查和必要逻辑测试；交互改动用浏览器联调关键路径，检查控制台错误。
- 删除测试至少保留每个模式一个项目和会话；保留既有 QA 回归项目、冒烟项目及其 50/100 分历史记录。
- 交付说明修改、实际验证及未验证范围；未经执行的构建、迁移和联调不得称为通过。
