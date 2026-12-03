import { ref, onBeforeUnmount } from "vue";
import { storeToRefs } from "pinia";
import { apiDelete, apiGet, apiPut, apiPost, apiStreamPost, setUnauthorizedHandler } from "../api/client.js";
import {
  ERROR_MESSAGES,
  LOADING_ACTIONS,
  MESSAGE_STATUS,
  MODES,
  STREAM_ACTIONS,
  UI_TEXT,
} from "../constants/app.js";
import { useAppStore } from "../stores/appStore.js";
import { cloneValue } from "../utils/clone.js";
import { debounce } from "../utils/timing.js";

// 模型生成、简历解析、面试启停属于长耗时请求，不能沿用全局 20 秒超时。
const LONG_REQUEST_TIMEOUT_MS = 300000;
// 面试启动已改为后台任务，轮询最多等待 10 分钟（实测首问约 3 分钟）。
const INTERVIEW_START_TIMEOUT_MS = 600000;
// 面试报告需要汇总整场对话，后端实测可达十分钟级，轮询上限放宽到 20 分钟。
const REPORT_TIMEOUT_MS = 1200000;
// 后台任务状态轮询间隔。
const JOB_POLL_INTERVAL_MS = 2500;
// 流式响应连续 180 秒没有任何新数据时主动中断，避免页面无限等待。
const STREAM_IDLE_TIMEOUT_MS = 180000;

/**
 * 读取一段流式数据，空闲超过上限时中止请求并抛出可读错误。
 * @param {ReadableStreamDefaultReader<Uint8Array>} reader NDJSON 流读取器
 * @param {AbortController} controller 本轮流式请求的控制器
 * @returns {Promise<ReadableStreamReadResult<Uint8Array>>} 单次读取结果
 */
const readStreamChunkWithTimeout = (reader, controller) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      controller.abort();
      reject(new Error("流式响应长时间没有新数据，已自动中断，请重试本轮回答。"));
    }, STREAM_IDLE_TIMEOUT_MS);
    reader.read().then(
      (result) => {
        clearTimeout(timer);
        resolve(result);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });

/**
 * 轮询面试后台任务（启动/报告），直到完成、失败或超时。
 * @param {string} statusPath 状态接口路径，例如 /api/interview/start/status
 * @param {string} runId 后台任务 ID
 * @param {number} timeoutMs 最长等待毫秒数
 * @param {(elapsedSeconds: number) => void} [onTick] 每次轮询时的进度回调
 * @returns {Promise<Object>} 任务完成时的状态响应
 */
const pollInterviewJob = async (statusPath, runId, timeoutMs, onTick) => {
  const startedAt = Date.now();
  while (true) {
    const result = await apiGet(`${statusPath}?run_id=${encodeURIComponent(runId)}`);
    if (result.status === "completed") {
      return result;
    }
    if (result.status === "failed" || result.status === "cancelled") {
      throw new Error(result.detail || "后台任务执行失败，请稍后重试。");
    }
    if (Date.now() - startedAt > timeoutMs) {
      throw new Error("后台任务等待超时，请稍后刷新页面查看结果。");
    }
    if (onTick) {
      onTick(Math.floor((Date.now() - startedAt) / 1000));
    }
    await new Promise((resolve) => setTimeout(resolve, JOB_POLL_INTERVAL_MS));
  }
};

export function useInterviewApp() {
  const firstReplySeconds = ref(null);
  let waitInterval;
  // 收到本轮首段正文、请求结束或页面卸载时释放计时器。
  function finishFirstReplyWait() {
    clearInterval(waitInterval);
    firstReplySeconds.value = null;
  }

  // 这是前端最核心的业务编排层。
  //
  // 你可以把它理解成：
  // - store 负责“存状态”
  // - api/client 负责“发请求”
  // - 当前这个 composable 负责“把页面动作串成完整业务流程”
  //
  // 例如“发送一条问答消息”，不是简单调一个接口，而是：
  // 1. 读取输入框
  // 2. 做乐观更新
  // 3. 发起流式请求
  // 4. 持续更新消息
  // 5. 处理停止、重试、报错
  const appStore = useAppStore();
  const {
    bootstrapping,
    auth,
    candidate,
    weather,
    meta,
    langsmith,
    langsmithStatus,
    historyRecords,
    selectedHistoryRecord,
    workspace,
    authMode,
    loginForm,
    registerForm,
    mode,
    selectedRole,
    resumeFile,
    qaInput,
    interviewInput,
    loadingAction,
    progressMessage,
    typingState,
    stopRequested,
    errorMessage,
    themeMode,
    isTyping,
    activeModeMeta,
    currentHistory,
    showQaWelcome,
    showInterviewWelcome,
    activeProject,
    activeConversation,
    canResumeCurrentReply,
    canRetryCurrentReply,
    currentRunId,
  } = storeToRefs(appStore);

  // 历史面试列表切换时不需要每次都立刻请求，先做一次轻量防抖。
  const debouncedHistoryLoader = debounce(() => {
    loadHistoryRecordsImmediate();
  }, 260);

  // 快速切换历史记录时，用请求代次避免旧响应覆盖新详情。
  let historyDetailRequestSeq = 0;

  // 浏览器语音合成是全局单例，停止、结束面试时必须主动打断，
  // 否则面试已经中断，数字面试官还在继续播报上一条问题。
  const cancelSpeech = () => {
    if (typeof window !== "undefined" && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
  };

  // 全局 401 处理：登录态失效时停止生成、清空用户状态并退回登录页。
  // 登录/注册接口本身的 401（账号密码错误）不会重置，因为此时尚未登录。
  setUnauthorizedHandler(() => {
    if (!auth.value?.authenticated) {
      return;
    }
    cancelSpeech();
    finishFirstReplyWait();
    typingState.value?.controller?.abort();
    appStore.resetAfterLogout();
    appStore.setErrorMessage("登录状态已失效，请重新登录。");
  });

  onBeforeUnmount(() => {
    finishFirstReplyWait();
    // 页面销毁前，如果还在流式回复或播报，就主动中断。
    typingState.value?.controller?.abort();
    cancelSpeech();
  });

  async function bootstrap() {
    /*
     * 首屏初始化入口：
     * -----------------------------------------------------------------------
     * 前端页面刚打开时，并不知道用户是否登录、当前会话是谁、岗位选项有哪些。
     * 所以先调用 /api/bootstrap，让后端一次性返回首屏需要的大部分状态。
     *
     * 前端拿到数据后调用 applyBootstrapPayload 写入 Pinia，
     * 页面会基于 Pinia 状态自动切换到登录页、工作台或后台。
     */
    bootstrapping.value = true;
    appStore.setErrorMessage("");
    try {
      // 前后端同时启动时，FastAPI 可能仍在加载 Python 依赖。
      // 首屏对网络错误做有限重试，避免只因后端慢几秒就直接显示失败页。
      let data = null;
      let lastError = null;
      for (let attempt = 0; attempt < 15; attempt += 1) {
        try {
          data = await apiGet("/api/bootstrap");
          break;
        } catch (error) {
          lastError = error;
          await new Promise((resolve) => setTimeout(resolve, 1000));
        }
      }
      if (!data) {
        throw lastError || new Error("后端服务尚未启动。");
      }
      appStore.applyBootstrapPayload(data);
      await refreshRoleOptions({ silent: true });
      const pendingRunId = data.candidate?.pending_run_id;
      if (pendingRunId) {
        // 如果上一次面试流式生成时用户断线/刷新，
        // 后端可能已经凭 run_id 在 Redis/RunStore 中保存了最终结果。
        // 这里尝试恢复，避免一刷新就丢失模型回答。
        const recovered = await recoverCompletedInterviewRun(pendingRunId);
        if (recovered?.candidate) {
          candidate.value = recovered.candidate;
          appStore.setCurrentCitations(recovered.evidence || []);
        }
      }
    } catch (error) {
      appStore.setErrorMessage(normalizeErrorMessage(error, ERROR_MESSAGES.BOOTSTRAP));
    } finally {
      bootstrapping.value = false;
    }
  }

  async function refreshBootstrapData() {
    try {
      const data = await apiGet("/api/bootstrap");
      appStore.applyBootstrapPayload(data);
      return data;
    } catch (error) {
      appStore.setErrorMessage(normalizeErrorMessage(error, ERROR_MESSAGES.BOOTSTRAP));
      return null;
    }
  }

  async function refreshRoleOptions(options = {}) {
    const silent = Boolean(options.silent);
    try {
      const data = await apiGet("/api/roles");
      appStore.setRoleOptions(data.role_options || []);
      return data.role_options || [];
    } catch (error) {
      if (!silent) {
        appStore.setErrorMessage(normalizeErrorMessage(error, "刷新岗位配置失败。"));
      }
      return meta.value.role_options || [];
    }
  }

  function syncAppPayload(data, options = {}) {
    // 后端很多接口都会返回“最新的全局状态”。
    // 所以前端通常不是只改一个字段，而是把整包 payload 再同步回 store。
    // syncMode=false 避免置顶/改名等操作把用户从当前页面切走。
    appStore.applyBootstrapPayload(data, { syncMode: false });
    if (options.mode) {
      appStore.setMode(options.mode);
    }
  }

  async function login() {
    if (loadingAction.value) {
      return;
    }
    // 登录成功后，后端通过 Set-Cookie 写入 HttpOnly Session Cookie。
    // 前端不保存 token，只同步后端返回的用户和工作区状态。
    appStore.setLoadingAction(LOADING_ACTIONS.LOGIN);
    appStore.setErrorMessage("");
    try {
      const data = await apiPost("/api/auth/login", loginForm.value);
      syncAppPayload(data);
      await refreshRoleOptions({ silent: true });
      appStore.resetLoginForm();
    } catch (error) {
      appStore.setErrorMessage(normalizeErrorMessage(error, ERROR_MESSAGES.LOGIN));
    } finally {
      appStore.setLoadingAction("");
    }
  }

  async function register() {
    if (loadingAction.value) {
      return;
    }
    // 注册后直接进入登录态：后端创建用户、创建 session、返回首屏 payload。
    appStore.setLoadingAction(LOADING_ACTIONS.REGISTER);
    appStore.setErrorMessage("");
    try {
      const data = await apiPost("/api/auth/register", registerForm.value);
      syncAppPayload(data);
      await refreshRoleOptions({ silent: true });
      appStore.resetRegisterForm();
    } catch (error) {
      appStore.setErrorMessage(normalizeErrorMessage(error, ERROR_MESSAGES.REGISTER));
    } finally {
      appStore.setLoadingAction("");
    }
  }

  async function logout() {
    // 退出登录需要两步：
    // 1. 后端删除 session 并清 Cookie
    // 2. 前端清空 Pinia 中的用户、会话和历史状态
    cancelSpeech();
    finishFirstReplyWait();
    typingState.value?.controller?.abort();
    appStore.setLoadingAction(LOADING_ACTIONS.LOGOUT);
    appStore.setErrorMessage("");
    try {
      await apiPost("/api/auth/logout", {});
      appStore.resetAfterLogout();
    } catch (error) {
      appStore.setErrorMessage(normalizeErrorMessage(error, ERROR_MESSAGES.LOGOUT));
    } finally {
      appStore.setLoadingAction("");
    }
  }

  async function saveLangSmith() {
    appStore.setLoadingAction(LOADING_ACTIONS.LANGSMITH);
    appStore.setErrorMessage("");
    try {
      const result = await apiPost("/api/langsmith/config", langsmith.value);
      appStore.setLangsmith({
        ...langsmith.value,
        enabled: result.enabled,
        project: result.project,
      });
      langsmithStatus.value = result.status_message;
    } catch (error) {
      appStore.setErrorMessage(normalizeErrorMessage(error, ERROR_MESSAGES.LANGSMITH_SAVE));
    } finally {
      appStore.setLoadingAction("");
    }
  }

  /**
   * 上传当前待选简历，默认仅覆盖当前会话，也可同步为项目默认简历。
   * @param {Object} [options={}] 上传选项，包含 silent 和 saveAsDefault
   * @returns {Promise<Object|undefined>} 更新后的候选人状态
   */
  async function uploadResume(options = {}) {
    if (!resumeFile.value || !candidate.value) {
      return;
    }
    appStore.setLoadingAction(LOADING_ACTIONS.RESUME);
    appStore.setProgressMessage("正在分析简历...");
    appStore.setErrorMessage("");
    try {
      const formData = new FormData();
      // 字段名 file 要和 FastAPI 接口参数名保持一致。
      // 后端通过 UploadFile 接收这个文件，再解析简历文本。
      formData.append("file", resumeFile.value);
      formData.append("save_as_default", options.saveAsDefault ? "true" : "false");
      const result = await apiPost("/api/resume/upload", formData, { timeout: LONG_REQUEST_TIMEOUT_MS });
      candidate.value = result.candidate;
      if (result.workspace) appStore.setWorkspace(result.workspace);
      appStore.setResumeFile(null);
      return result.candidate;
    } catch (error) {
      if (!options.silent) {
        appStore.setErrorMessage(normalizeErrorMessage(error, ERROR_MESSAGES.RESUME_UPLOAD));
      }
      throw error;
    } finally {
      appStore.setLoadingAction("");
      appStore.setProgressMessage("");
    }
  }

  /**
   * 清除项目默认简历，或移除当前会话覆盖并恢复继承项目默认简历。
   * @param {string} [scope=conversation] 清除范围：project 或 conversation
   * @returns {Promise<void>}
   */
  async function clearResume(scope = "conversation") {
    if (!candidate.value) {
      return;
    }
    appStore.setLoadingAction(LOADING_ACTIONS.RESUME_CLEAR);
    appStore.setErrorMessage("");
    try {
      const result = await apiPost("/api/resume/clear", { scope });
      candidate.value = result.candidate;
      if (result.workspace) appStore.setWorkspace(result.workspace);
      appStore.setResumeFile(null);
    } catch (error) {
      appStore.setErrorMessage(normalizeErrorMessage(error, ERROR_MESSAGES.RESUME_CLEAR));
    } finally {
      appStore.setLoadingAction("");
    }
  }

  async function clearQaHistory() {
    if (!candidate.value || isTyping.value || loadingAction.value) {
      return;
    }
    appStore.setLoadingAction(LOADING_ACTIONS.QA_CLEAR);
    appStore.setErrorMessage("");
    try {
      const result = await apiPost("/api/qa/clear", {});
      candidate.value = result.candidate;
    } catch (error) {
      appStore.setErrorMessage(normalizeErrorMessage(error, ERROR_MESSAGES.QA_CLEAR));
    } finally {
      appStore.setLoadingAction("");
    }
  }

  async function ensureCandidateReady() {
    // 页面刷新或切会话后，前端可能已经登录，但当前候选人状态还没同步回来。
    if (candidate.value || !auth.value.authenticated) {
      return candidate.value;
    }
    try {
      const data = await apiPost("/api/candidate/load", {});
      syncAppPayload(data);
      return candidate.value;
    } catch (error) {
      appStore.setErrorMessage(normalizeErrorMessage(error, "初始化当前会话状态失败。"));
      return null;
    }
  }

  /**
   * 启动本轮面试，并在有待上传文件时先按用户选择保存简历。
   * @param {Object} [options={}] 启动选项，saveAsDefault 控制是否设为项目默认简历
   * @returns {Promise<void>}
   */
  async function startInterview(options = {}) {
    await ensureCandidateReady();
    if (!candidate.value || isTyping.value || loadingAction.value) {
      return;
    }
    // 重新开始面试时，清掉上一轮残留的播报、输入内容和 Agent 事件。
    cancelSpeech();
    appStore.setInterviewInput("");
    appStore.beginAgentRun("");
    appStore.setLoadingAction(LOADING_ACTIONS.INTERVIEW_START);
    appStore.setErrorMessage("");
    // 启动阶段的反馈由配置页按钮的“准备中...”承担，
    // 不在页面标题下额外展示“正在生成首个问题”，避免和已展示的题目冲突。
    appStore.setProgressMessage("");
    try {
      await refreshRoleOptions({ silent: true });
      if (resumeFile.value) {
        await uploadResume({ silent: true, saveAsDefault: options.saveAsDefault });
        appStore.setLoadingAction(LOADING_ACTIONS.INTERVIEW_START);
      }
      // 开始面试不是只生成一句话：
      // 后端会初始化 interview_state、结合后台岗位模板/题库、生成首个问题。
      // 启动已改为后台任务，接口立即返回 run_id，再轮询到首个问题生成完成。
      const result = await apiPost("/api/interview/start", { role: selectedRole.value }, { timeout: LONG_REQUEST_TIMEOUT_MS });
      if (result.status === "running" && result.run_id) {
        appStore.setProgressMessage("正在准备面试，请稍候...");
        const status = await pollInterviewJob(
          "/api/interview/start/status",
          result.run_id,
          INTERVIEW_START_TIMEOUT_MS,
          (elapsedSeconds) => {
            appStore.setProgressMessage(
              `正在准备面试，已等待 ${elapsedSeconds} 秒（通常需要约 3 分钟）...`,
            );
          },
        );
        if (!status.candidate) {
          throw new Error(status.detail || "面试启动完成，但当前会话未找到结果，请刷新页面重试。");
        }
        candidate.value = status.candidate;
      } else {
        // 兼容旧版后端：同步返回 candidate。
        candidate.value = result.candidate;
      }
    } catch (error) {
      appStore.setErrorMessage(normalizeErrorMessage(error, ERROR_MESSAGES.INTERVIEW_START));
    } finally {
      appStore.setLoadingAction("");
      appStore.setProgressMessage("");
    }
  }

  async function endInterview() {
    if (!candidate.value || isTyping.value || loadingAction.value) {
      return false;
    }
    // 结束面试后不应继续播报最后一条问题。
    cancelSpeech();
    appStore.setLoadingAction(LOADING_ACTIONS.INTERVIEW_END);
    appStore.setErrorMessage("");
    try {
      const result = await apiPost("/api/interview/end", {}, { timeout: LONG_REQUEST_TIMEOUT_MS });
      candidate.value = result.candidate;
      return true;
    } catch (error) {
      appStore.setErrorMessage(normalizeErrorMessage(error, ERROR_MESSAGES.INTERVIEW_END));
      return false;
    } finally {
      appStore.setLoadingAction("");
    }
  }

  async function generateReport() {
    if (!candidate.value || isTyping.value || loadingAction.value) {
      return;
    }
    cancelSpeech();
    appStore.setLoadingAction(LOADING_ACTIONS.REPORT);
    appStore.setErrorMessage("");
    appStore.setProgressMessage("正在生成报告...");
    // 报告生成耗时较长，按秒刷新等待时长，让用户确认系统仍在工作。
    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      const elapsed = Math.floor((Date.now() - startedAt) / 1000);
      appStore.setProgressMessage(`正在生成报告，已等待 ${elapsed} 秒（通常需要数分钟）...`);
    }, 1000);
    try {
      // 报告生成已改为后台任务，接口立即返回 run_id，再轮询到报告产出完成。
      const result = await apiPost("/api/interview/report", {}, { timeout: LONG_REQUEST_TIMEOUT_MS });
      if (result.status === "running" && result.run_id) {
        const status = await pollInterviewJob(
          "/api/interview/report/status",
          result.run_id,
          REPORT_TIMEOUT_MS,
        );
        if (!status.candidate) {
          throw new Error(status.detail || "报告生成完成，但当前会话未找到结果，请刷新页面重试。");
        }
        candidate.value = status.candidate;
      } else {
        // 兼容旧版后端：同步返回 candidate。
        candidate.value = result.candidate;
      }
      await loadHistoryRecordsImmediate();
      appStore.setMode(MODES.INTERVIEW);
    } catch (error) {
      appStore.setErrorMessage(normalizeErrorMessage(error, ERROR_MESSAGES.REPORT));
    } finally {
      window.clearInterval(timer);
      appStore.setLoadingAction("");
      appStore.setProgressMessage("");
    }
  }

  /**
   * 加载历史面试某一页数据，分页信息以接口返回为准。
   * @param {Object} [options={}] 加载选项
   * @param {number} [options.page] 目标页码，默认使用当前页码
   * @returns {Promise<void>}
   */
  async function loadHistoryRecordsImmediate(options = {}) {
    if (!auth.value.authenticated) {
      return;
    }
    const page = Math.max(1, Number(options.page || appStore.historyPage || 1));
    const pageSize = appStore.historyPageSize || 10;
    appStore.setLoadingAction(LOADING_ACTIONS.HISTORY);
    appStore.setErrorMessage("");
    try {
      const result = await apiGet(`/api/history/interviews?page=${page}&page_size=${pageSize}`);
      historyRecords.value = result.records || [];
      appStore.setHistoryPagination({
        page: Number(result.page) || page,
        pageSize: Number(result.page_size) || pageSize,
        total: Number.isFinite(Number(result.total)) ? Number(result.total) : historyRecords.value.length,
      });
      if (selectedHistoryRecord.value && !historyRecords.value.some((record) => record.id === selectedHistoryRecord.value.id)) {
        appStore.setSelectedHistoryRecord(null);
      }
    } catch (error) {
      appStore.setErrorMessage(normalizeErrorMessage(error, ERROR_MESSAGES.HISTORY_LIST));
    } finally {
      appStore.setLoadingAction("");
    }
  }

  /**
   * 切换历史列表页码并加载对应页数据。
   * @param {number} page 目标页码
   * @returns {Promise<void>}
   */
  async function selectHistoryPage(page) {
    const targetPage = Math.max(1, Number(page) || 1);
    appStore.setHistoryPagination({ page: targetPage });
    await loadHistoryRecordsImmediate({ page: targetPage });
  }

  async function completeOnboarding(completed = true) {
    appStore.setLoadingAction(LOADING_ACTIONS.WORKSPACE);
    try {
      const data = await apiPost("/api/workspace/onboarding", { completed });
      syncAppPayload(data);
    } catch (error) {
      appStore.setErrorMessage(normalizeErrorMessage(error, "更新新手引导状态失败。"));
    } finally {
      appStore.setLoadingAction("");
    }
  }

  /**
   * 创建带岗位信息的项目空间，失败时保留表单内容并抛出错误。
   * @param {Object} payload 项目名称、岗位、公司、城市和 JD
   * @returns {Promise<void>}
   */
  async function createProject(payload) {
    appStore.setLoadingAction(LOADING_ACTIONS.WORKSPACE);
    appStore.setErrorMessage("");
    try {
      const data = await apiPost("/api/workspace/projects", payload);
      syncAppPayload(data);
    } catch (error) {
      appStore.setErrorMessage(normalizeErrorMessage(error, "新建项目失败。"));
      throw error;
    } finally {
      appStore.setLoadingAction("");
    }
  }

  /**
   * 更新项目空间名称和岗位信息，失败时保留编辑状态并抛出错误。
   * @param {string} projectId 项目 ID
   * @param {Object} payload 项目名称、岗位、公司、城市和 JD
   * @returns {Promise<void>}
   */
  async function renameProject(projectId, payload) {
    appStore.setLoadingAction(LOADING_ACTIONS.WORKSPACE);
    appStore.setErrorMessage("");
    try {
      const data = await apiPut(`/api/workspace/projects/${projectId}`, payload);
      syncAppPayload(data);
    } catch (error) {
      appStore.setErrorMessage(normalizeErrorMessage(error, "重命名项目失败。"));
      throw error;
    } finally {
      appStore.setLoadingAction("");
    }
  }

  async function activateProject(projectId) {
    if (isTyping.value || loadingAction.value) {
      return;
    }
    cancelSpeech();
    appStore.setLoadingAction(LOADING_ACTIONS.WORKSPACE);
    try {
      const data = await apiPost(`/api/workspace/projects/${projectId}/activate`, {});
      syncAppPayload(data);
      // 项目切换会激活另一个会话，旧会话的输入、简历和 Agent 事件都不再适用。
      appStore.setProgressMessage("");
      appStore.setErrorMessage("");
      appStore.setQaInput("");
      appStore.setInterviewInput("");
      appStore.setResumeFile(null);
      appStore.beginAgentRun("");
    } catch (error) {
      appStore.setErrorMessage(normalizeErrorMessage(error, "切换项目失败。"));
      throw error;
    } finally {
      appStore.setLoadingAction("");
    }
  }

  async function togglePinProject(projectId) {
    appStore.setLoadingAction(LOADING_ACTIONS.WORKSPACE);
    try {
      const data = await apiPost(`/api/workspace/projects/${projectId}/pin`, {});
      syncAppPayload(data);
    } catch (error) {
      appStore.setErrorMessage(normalizeErrorMessage(error, "更新项目置顶状态失败。"));
      throw error;
    } finally {
      appStore.setLoadingAction("");
    }
  }

  async function deleteProject(projectId) {
    appStore.setLoadingAction(LOADING_ACTIONS.WORKSPACE);
    try {
      const data = await apiDelete(`/api/workspace/projects/${projectId}`);
      syncAppPayload(data);
    } finally {
      appStore.setLoadingAction("");
    }
  }

  async function createConversation(projectId, name) {
    // 会话属于工作区状态，最终以后端返回为准。
    // 前端不自己拼接 conversations，避免排序、置顶、激活状态和后端不一致。
    appStore.setLoadingAction(LOADING_ACTIONS.WORKSPACE);
    appStore.setErrorMessage("");
    try {
      const data = await apiPost(`/api/workspace/projects/${projectId}/conversations`, { name });
      syncAppPayload(data);
    } catch (error) {
      appStore.setErrorMessage(normalizeErrorMessage(error, "创建会话失败。"));
      throw error;
    } finally {
      appStore.setLoadingAction("");
    }
  }

  async function renameConversation(conversationId, name) {
    appStore.setLoadingAction(LOADING_ACTIONS.WORKSPACE);
    appStore.setErrorMessage("");
    try {
      const data = await apiPut(`/api/workspace/conversations/${conversationId}`, { name });
      syncAppPayload(data);
    } catch (error) {
      appStore.setErrorMessage(normalizeErrorMessage(error, "重命名会话失败。"));
      throw error;
    } finally {
      appStore.setLoadingAction("");
    }
  }

  async function activateConversation(conversationId) {
    // 切换会话会影响右侧聊天历史、简历、报告和当前模式。
    // 所以接口返回后要 syncAppPayload，而不是只改一个 active_conversation_id。
    if (isTyping.value || loadingAction.value) {
      return;
    }
    cancelSpeech();
    appStore.setLoadingAction(LOADING_ACTIONS.WORKSPACE);
    try {
      const data = await apiPost(`/api/workspace/conversations/${conversationId}/activate`, {});
      syncAppPayload(data);
      // 切换会话后旧会话的输入、简历选择和 Agent 事件都不再适用。
      appStore.setProgressMessage("");
      appStore.setErrorMessage("");
      appStore.setQaInput("");
      appStore.setInterviewInput("");
      appStore.setResumeFile(null);
      appStore.beginAgentRun("");
    } catch (error) {
      appStore.setErrorMessage(normalizeErrorMessage(error, "切换会话失败。"));
      throw error;
    } finally {
      appStore.setLoadingAction("");
    }
  }

  async function togglePinConversation(conversationId) {
    appStore.setLoadingAction(LOADING_ACTIONS.WORKSPACE);
    try {
      const data = await apiPost(`/api/workspace/conversations/${conversationId}/pin`, {});
      syncAppPayload(data);
    } catch (error) {
      appStore.setErrorMessage(normalizeErrorMessage(error, "更新会话置顶状态失败。"));
      throw error;
    } finally {
      appStore.setLoadingAction("");
    }
  }

  let modeUpdateQueue = Promise.resolve();

  function updateConversationMode(conversationId, preferredMode) {
    const conversation = workspace.value.projects
      .flatMap((project) => project.conversations)
      .find((item) => item.id === conversationId);
    if (conversation) conversation.preferred_mode = preferredMode;
    modeUpdateQueue = modeUpdateQueue.then(() => saveConversationMode(conversationId, preferredMode));
    return modeUpdateQueue;
  }

  async function saveConversationMode(conversationId, preferredMode) {
    try {
      await apiPost(`/api/workspace/conversations/${conversationId}/mode`, { preferred_mode: preferredMode });
    } catch (error) {
      appStore.setErrorMessage(normalizeErrorMessage(error, "同步会话模式失败。"));
    }
  }

  async function deleteConversation(conversationId) {
    appStore.setLoadingAction(LOADING_ACTIONS.WORKSPACE);
    try {
      const data = await apiDelete(`/api/workspace/conversations/${conversationId}`);
      syncAppPayload(data);
    } finally {
      appStore.setLoadingAction("");
    }
  }

  function loadHistoryRecords() {
    debouncedHistoryLoader();
  }

  async function openHistoryRecord(recordId) {
    const requestSeq = ++historyDetailRequestSeq;
    appStore.setLoadingAction(LOADING_ACTIONS.HISTORY);
    appStore.setErrorMessage("");
    appStore.setSelectedHistoryRecord(null);
    try {
      const result = await apiGet(`/api/history/interviews/${recordId}`);
      if (requestSeq !== historyDetailRequestSeq) {
        return;
      }
      appStore.setSelectedHistoryRecord(result.record || null);
      appStore.setMode(MODES.HISTORY);
    } catch (error) {
      if (requestSeq !== historyDetailRequestSeq) {
        return;
      }
      appStore.setErrorMessage(normalizeErrorMessage(error, ERROR_MESSAGES.HISTORY_DETAIL));
    } finally {
      if (requestSeq === historyDetailRequestSeq) {
        appStore.setLoadingAction("");
      }
    }
  }

  async function restoreHistoryRecord(recordId) {
    if (isTyping.value || loadingAction.value) return false;
    appStore.setLoadingAction(LOADING_ACTIONS.HISTORY);
    appStore.setErrorMessage("");
    try {
      const result = await apiPost(`/api/history/interviews/${recordId}/restore`, {});
      candidate.value = result.candidate;
      // 恢复后把会话模式持久化为面试，刷新页面仍停留在面试复盘。
      const conversationId = result.candidate?.conversation_id || workspace.value.active_conversation_id;
      if (conversationId) {
        await updateConversationMode(conversationId, MODES.INTERVIEW);
      }
      appStore.setMode(MODES.INTERVIEW);
      appStore.beginAgentRun("");
      return true;
    } catch (error) {
      appStore.setErrorMessage(normalizeErrorMessage(error, ERROR_MESSAGES.HISTORY_RESTORE));
      return false;
    } finally {
      appStore.setLoadingAction("");
    }
  }

  async function sendQaMessage() {
    await ensureCandidateReady();
    if (!candidate.value || !qaInput.value.trim() || isTyping.value || loadingAction.value) {
      return;
    }

    // 乐观更新 optimistic update：
    // 用户点击发送后，前端先展示用户气泡和 AI 占位气泡。
    // 这样即使模型还没开始返回，用户也能看到页面有反馈。
    const message = qaInput.value.trim();
    qaInput.value = "";
    appStore.setErrorMessage("");

    const optimistic = cloneValue(candidate.value);
    optimistic.qa_history.push({ role: "user", content: message });
    optimistic.qa_history.push({
      role: "assistant",
      content: UI_TEXT.QA_PENDING_MESSAGE,
      status: MESSAGE_STATUS.GENERATING,
    });
    candidate.value = optimistic;

    await streamAssistantReply({
      path: "/api/qa/chat/stream",
      payload: { message, action: STREAM_ACTIONS.SEND },
      historyKey: "qa_history",
      assistantIndex: optimistic.qa_history.length - 1,
      pendingMessage: UI_TEXT.QA_PENDING_MESSAGE,
      fallbackErrorMessage: ERROR_MESSAGES.QA_STREAM,
      abortedMessage: "这次回答已被手动停止，你可以继续生成或重试本轮回答。",
    });
  }

  async function sendInterviewMessage() {
    await ensureCandidateReady();
    if (!candidate.value || !candidate.value.interview_started || candidate.value.interview_finished || !interviewInput.value.trim() || isTyping.value || loadingAction.value) {
      return;
    }
    const message = interviewInput.value.trim();
    interviewInput.value = "";
    appStore.setErrorMessage("");

    const optimistic = cloneValue(candidate.value);
    // 面试模式和问答模式共用同一个流式函数，
    // 区别只是 historyKey、接口路径和 pending 文案不同。
    optimistic.interview_history.push({ role: "user", content: message });
    optimistic.interview_history.push({
      role: "assistant",
      content: UI_TEXT.INTERVIEW_PENDING_MESSAGE,
      status: MESSAGE_STATUS.GENERATING,
    });
    candidate.value = optimistic;

    await streamAssistantReply({
      path: "/api/interview/message/stream",
      payload: { message, action: STREAM_ACTIONS.SEND },
      historyKey: "interview_history",
      assistantIndex: optimistic.interview_history.length - 1,
      pendingMessage: UI_TEXT.INTERVIEW_PENDING_MESSAGE,
      fallbackErrorMessage: ERROR_MESSAGES.INTERVIEW_STREAM,
      abortedMessage: "这轮回复已被手动停止，你可以继续生成或重试本轮回答。",
    });
  }

  async function resumeQaReply() {
    await retryOrResumeHistory({
      path: "/api/qa/chat/stream",
      historyKey: "qa_history",
      pendingMessage: UI_TEXT.QA_PENDING_MESSAGE,
      action: STREAM_ACTIONS.RESUME,
      fallbackErrorMessage: ERROR_MESSAGES.STREAM_RESUME,
      abortedMessage: "继续生成已被停止。",
    });
  }

  async function retryQaReply() {
    await retryOrResumeHistory({
      path: "/api/qa/chat/stream",
      historyKey: "qa_history",
      pendingMessage: UI_TEXT.QA_PENDING_MESSAGE,
      action: STREAM_ACTIONS.RETRY,
      fallbackErrorMessage: ERROR_MESSAGES.STREAM_RETRY,
      abortedMessage: "重试已被停止。",
    });
  }

  async function resumeInterviewReply() {
    await retryOrResumeHistory({
      path: "/api/interview/message/stream",
      historyKey: "interview_history",
      pendingMessage: UI_TEXT.INTERVIEW_PENDING_MESSAGE,
      action: STREAM_ACTIONS.RESUME,
      fallbackErrorMessage: ERROR_MESSAGES.STREAM_RESUME,
      abortedMessage: "继续生成已被停止。",
    });
  }

  async function retryInterviewReply() {
    await retryOrResumeHistory({
      path: "/api/interview/message/stream",
      historyKey: "interview_history",
      pendingMessage: UI_TEXT.INTERVIEW_PENDING_MESSAGE,
      action: STREAM_ACTIONS.RETRY,
      fallbackErrorMessage: ERROR_MESSAGES.STREAM_RETRY,
      abortedMessage: "重试已被停止。",
    });
  }

  async function retryOrResumeHistory({ path, historyKey, pendingMessage, action, fallbackErrorMessage, abortedMessage }) {
    if (!candidate.value || isTyping.value) {
      return;
    }

    const optimistic = cloneValue(candidate.value);
    const history = optimistic[historyKey];
    if (!history?.length || history[history.length - 1]?.role !== "assistant") {
      return;
    }
    const previousReply = (history[history.length - 1].content || "").replace(UI_TEXT.INTERRUPTED_SUFFIX, "");

    history[history.length - 1] = {
      ...history[history.length - 1],
      content: action === STREAM_ACTIONS.RESUME && previousReply ? previousReply : pendingMessage,
      status: MESSAGE_STATUS.GENERATING,
    };
    candidate.value = optimistic;

    // retry：后端重新生成上一轮回答。
    // resume：后端基于已生成的 partial reply 继续生成。
    await streamAssistantReply({
      path,
      payload: { action, ...(action === STREAM_ACTIONS.RESUME ? { partial_reply: previousReply } : {}) },
      historyKey,
      assistantIndex: history.length - 1,
      pendingMessage,
      fallbackErrorMessage,
      abortedMessage,
      previousReply,
    });
  }

  async function streamAssistantReply({
    path,
    payload,
    historyKey,
    assistantIndex,
    pendingMessage,
    fallbackErrorMessage,
    abortedMessage,
    previousReply = "",
  }) {
    /*
     * 真流式链路：
     * -----------------------------------------------------------------------
     * 1. fetch 请求后端流式接口。
     * 2. response.body.getReader() 循环读取字节流。
     * 3. TextDecoder 把 Uint8Array 解码成字符串。
     * 4. 后端约定每一行是一个 JSON 事件，前端按 \n 拆行解析。
     * 5. 收到 token/chunk 就更新当前 assistant 气泡。
     *
     * 这里是整个前端最值得学的地方：
     * 它把“后端持续 yield 数据”转换成“Vue 页面逐字/逐段更新”。
     */
    const controller = new AbortController();
    finishFirstReplyWait();
    const startedAt = performance.now();
    firstReplySeconds.value = 0;
    waitInterval = setInterval(() => {
      firstReplySeconds.value = Math.floor((performance.now() - startedAt) / 1000);
    }, 1000);
    let partialText = "";
    currentRunId.value = "";
    appStore.setTypingState({ historyKey, messageIndex: assistantIndex, controller });
    appStore.setStopRequested(false);
    appStore.setProgressMessage("");

    try {
      const response = await apiStreamPost(path, payload, controller.signal);
      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error("当前环境不支持流式读取。");
      }

      // TextDecoder 是浏览器内置对象，用来把二进制字节解码成 UTF-8 文本。
      const decoder = new TextDecoder("utf-8");
      let buffer = "";

      while (true) {
        const { done, value } = await readStreamChunkWithTimeout(reader, controller);
        if (done) {
          break;
        }
        // value 是本轮读取到的一小块 Uint8Array。
        // decoder.decode(..., { stream: true }) 表示后续可能还有没读完的字节。
        buffer += decoder.decode(value, { stream: true });
        buffer = handleStreamBuffer(buffer, historyKey, assistantIndex, pendingMessage, (chunkText, nextCandidate) => {
          partialText = chunkText;
          if (nextCandidate) {
            candidate.value = nextCandidate;
          }
        });
      }

      // reader 结束后再 decode 一次，用于刷出 TextDecoder 内部剩余字符。
      buffer += decoder.decode();
      handleStreamBuffer(buffer ? `${buffer}\n` : buffer, historyKey, assistantIndex, pendingMessage, (chunkText, nextCandidate) => {
        partialText = chunkText;
        if (nextCandidate) {
          candidate.value = nextCandidate;
        }
      });
      const finalMessage = candidate.value?.[historyKey]?.[assistantIndex];
      if (!finalMessage || finalMessage.status === MESSAGE_STATUS.GENERATING) {
        throw new Error("流式连接提前结束，正在尝试恢复本轮结果。");
      }
    } catch (error) {
      finishFirstReplyWait();
      if (error?.name === "AbortError") {
        // 用户点击“停止”会触发 AbortController.abort()，fetch 抛 AbortError。
        // 这不是系统崩溃，而是用户主动中断，所以标记为 interrupted。
        const currentMessage = candidate.value?.[historyKey]?.[assistantIndex];
        if (currentMessage?.status !== MESSAGE_STATUS.DONE) {
          // 停止信号可能比 done 事件晚到，已完成的回复不能又被标成中断。
          const interruptedText = partialText ? `${partialText}${UI_TEXT.INTERRUPTED_SUFFIX}` : previousReply || abortedMessage;
          appStore.updateHistoryMessage(historyKey, assistantIndex, interruptedText, MESSAGE_STATUS.INTERRUPTED);
        }
      } else {
        const recovered = path.includes("/api/interview/")
          ? await recoverCompletedInterviewRun(currentRunId.value)
          : null;
        // 面试模式支持 run_id 恢复：即使前端连接断了，后端 Agent 可能已经跑完。
        // 如果能恢复，就直接同步后端最终 candidate，减少用户丢结果的概率。
        if (recovered?.candidate) {
          candidate.value = recovered.candidate;
          appStore.setCurrentCitations(recovered.evidence || []);
          appStore.setErrorMessage("");
        } else {
          appStore.setErrorMessage(normalizeErrorMessage(error, fallbackErrorMessage));
          appStore.updateHistoryMessage(
            historyKey,
            assistantIndex,
            partialText || previousReply || error.message || "回复失败，请稍后重试。",
            MESSAGE_STATUS.INTERRUPTED,
          );
        }
      }
    } finally {
      finishFirstReplyWait();
      appStore.setTypingState(null);
      appStore.setStopRequested(false);
      appStore.setProgressMessage("");
    }
  }

  function handleStreamBuffer(buffer, historyKey, assistantIndex, pendingMessage, onProgress) {
    /*
     * 处理 NDJSON 流式事件：
     * -----------------------------------------------------------------------
     * NDJSON = Newline Delimited JSON，也就是“一行一个 JSON”。
     * 后端每 yield 一行，前端就能解析出一个事件。
     *
     * 但浏览器 read() 不保证每次刚好读到完整一行，所以：
     * - 完整行：立即 JSON.parse 并处理。
     * - 最后一段半行：作为 remainder 返回，下次继续拼。
     */
    const lines = buffer.split("\n");
    const remainder = lines.pop() ?? "";
    let currentText = getHistoryMessageContent(historyKey, assistantIndex);
    if (currentText === pendingMessage) {
      currentText = "";
    }

    lines.forEach((line) => {
      const raw = line.trim();
      if (!raw) {
        return;
      }
      let event;
      try {
        event = JSON.parse(raw);
      } catch {
        // 单行坏数据不应中断整条流，跳过该事件继续处理后续内容。
        return;
      }
      // event.type 决定这行事件要更新哪个前端状态。
      if (event.type === "run_started") {
        // 一次 Agent/流式任务开始，记录 run_id，后续可用于取消或恢复。
        appStore.beginAgentRun(event.run_id);
        appStore.recordAgentEvent(event);
        return;
      }
      if (["node_started", "node_finished", "tool_called", "retrieval_finished", "run_finished"].includes(event.type)) {
        // Agent 可视化事件：用于展示“哪个节点开始/结束、调用了什么工具、检索是否完成”。
        appStore.recordAgentEvent(event);
        if (event.content) appStore.setProgressMessage(event.content);
        return;
      }
      if (event.type === "status") {
        // 普通阶段提示，例如“正在检索知识库”“正在组织回答”。
        appStore.setProgressMessage(event.content || "");
        return;
      }
      if (event.type === "chunk" || event.type === "token") {
        // 模型真正生成的文本增量，追加到当前 assistant 气泡。
        if (event.content?.trim()) finishFirstReplyWait();
        currentText += event.content || "";
        appStore.updateHistoryMessage(historyKey, assistantIndex, currentText, MESSAGE_STATUS.GENERATING);
        onProgress(currentText);
        return;
      }
      if (event.type === "done") {
        // done 表示后端已经完成生成并持久化状态。
        // 如果后端返回 candidate，前端以 candidate 为准，避免本地状态和后端不一致。
        appStore.setCurrentCitations(event.evidence || []);
        if (event.candidate) {
          candidate.value = event.candidate;
        } else {
          appStore.updateHistoryMessage(historyKey, assistantIndex, currentText, MESSAGE_STATUS.DONE);
        }
        onProgress(event.reply || currentText, event.candidate || null);
        return;
      }
      if (event.type === "error") {
        // 普通流式错误，交给外层 catch 标记当前消息 interrupted。
        throw new Error(event.detail || "流式请求失败，请稍后重试。");
      }
      if (event.type === "run_error") {
        // Agent 工作流错误，同时记录到 Agent 面板，方便后台/前台调试。
        appStore.recordAgentEvent(event);
        throw new Error(event.detail || "Agent 工作流执行失败。");
      }
    });

    return remainder;
  }

  function getHistoryMessageContent(historyKey, messageIndex) {
    if (!candidate.value) {
      return "";
    }
    const history = candidate.value[historyKey];
    return history?.[messageIndex]?.content || "";
  }

  async function requestStopTyping() {
    // 用户点“停止”时，语音播报和流式生成要同时结束。
    cancelSpeech();
    appStore.setStopRequested(true);
    const controller = typingState.value?.controller;
    let cancellation = null;
    if (currentRunId.value && typingState.value?.historyKey === "interview_history") {
      cancellation = apiPost(`/api/platform/agent-runs/${currentRunId.value}/cancel`, {}).catch((error) => {
        // 停止信号常常和生成完成同时到达，此时后台 run 已经结束，不需要提示错误。
        const message = String(error?.message || "");
        if (!/不存在|已过期|404/.test(message)) {
          appStore.setErrorMessage(normalizeErrorMessage(error, "取消后台任务失败，请稍后检查结果。"));
        }
      });
    }
    controller?.abort();
    if (cancellation) await cancellation;
  }

  async function recoverCompletedInterviewRun(runId) {
    if (!runId) {
      return null;
    }
    // 模型线程可能比网络请求晚几秒结束，因此进行有限次数轮询。
    for (let attempt = 0; attempt < 8; attempt += 1) {
      try {
        return await apiPost(`/api/interview/runs/${runId}/recover`, {});
      } catch (error) {
        if (!String(error.message || "").includes("仍在生成")) {
          return null;
        }
        await new Promise((resolve) => setTimeout(resolve, 600));
      }
    }
    return null;
  }

  function normalizeErrorMessage(error, fallback) {
    const text = String(error?.message || fallback || "操作失败，请稍后重试。").trim();
    if (text.includes("401") || text.includes("未登录") || text.includes("登录已失效")) {
      return "登录状态已失效，请重新登录后再继续操作。";
    }
    if (text.includes("Network") || text.includes("Failed to fetch")) {
      return "网络连接失败，请检查后端服务或网络状态。";
    }
    if (text.includes("timeout")) {
      return "请求超时，请稍后重试。";
    }
    if (text.includes("简历")) {
      return text || "简历处理失败，请检查文件格式。";
    }
    return text || fallback || "操作失败，请稍后重试。";
  }

  // 这些包装函数显式把参数转交给 Pinia action。
  // 这样模板层拿到的是稳定的函数调用入口。
  function setAuthMode(nextMode) {
    appStore.setAuthMode(nextMode);
    appStore.setErrorMessage("");
  }

  function setLoginForm(payload) {
    appStore.setLoginForm(payload);
  }

  function setRegisterForm(payload) {
    appStore.setRegisterForm(payload);
  }

  function setSelectedRole(role) {
    appStore.setSelectedRole(role);
  }

  function setResumeFile(file) {
    appStore.setResumeFile(file);
  }

  function setQaInput(value) {
    appStore.setQaInput(value);
  }

  function setInterviewInput(value) {
    appStore.setInterviewInput(value);
  }

  function setLangsmith(payload) {
    appStore.setLangsmith(payload);
  }

  function setMode(nextMode) {
    appStore.setMode(nextMode);
    // 切换工作台模式时清理上一步残留的进度提示和错误，避免旧提示跨页面显示。
    appStore.setProgressMessage("");
    appStore.setErrorMessage("");
  }

  function dismissError() {
    appStore.setErrorMessage("");
  }

  function setWorkspace(payload) {
    appStore.setWorkspace(payload);
  }

  function setThemeMode(nextMode) {
    appStore.setThemeMode(nextMode);
  }

  return {
    // 页面层最终拿到两类东西：
    // 1. 响应式状态
    // 2. 可以触发的业务动作
    ...storeToRefs(appStore),
    firstReplySeconds,
    bootstrap,
    refreshBootstrapData,
    refreshRoleOptions,
    syncAppPayload,
    login,
    register,
    logout,
    saveLangSmith,
    uploadResume,
    clearResume,
    clearQaHistory,
    startInterview,
    endInterview,
    generateReport,
    loadHistoryRecords,
    selectHistoryPage,
    openHistoryRecord,
    restoreHistoryRecord,
    sendQaMessage,
    sendInterviewMessage,
    resumeQaReply,
    retryQaReply,
    resumeInterviewReply,
    retryInterviewReply,
    completeOnboarding,
    createProject,
    renameProject,
    activateProject,
    togglePinProject,
    deleteProject,
    createConversation,
    renameConversation,
    activateConversation,
    togglePinConversation,
    updateConversationMode,
    deleteConversation,
    requestStopTyping,
    setAuthMode,
    setLoginForm,
    setRegisterForm,
    setSelectedRole,
    setResumeFile,
    setQaInput,
    setInterviewInput,
    setLangsmith,
    setMode,
    setWorkspace,
    setThemeMode,
    dismissError,
  };
}
