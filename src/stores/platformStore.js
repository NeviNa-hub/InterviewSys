import { defineStore } from "pinia";
import { apiGet, apiPut, apiPost } from "../api/client.js";

// 模块级请求序号：连续刷新时只允许最后一次请求写入 Store，
// 避免较早发出的响应返回后覆盖较新的数据。
let dashboardRequestSeq = 0;

// 管理端使用独立 Store，避免候选人聊天状态和后台统计状态相互污染。
// Pinia Store 可以理解为“前端数据层”：页面组件负责展示，Store 负责保存后台数据和调用接口。
export const usePlatformStore = defineStore("platform", {
  state: () => ({
    // dashboard 总览指标，例如用户数、运行次数、报告数等。
    summary: null,
    // 以下列表分别对应后台页面中的表格数据。
    users: [],
    organizations: [],
    runs: [],
    interviewTasks: [],
    reports: [],
    metrics: [],
    // ECharts 图表数据。后端返回统一结构后，前端 ChartCard 负责渲染。
    charts: {
      run_status: [],
      latency_trend: [],
      score_trend: [],
      role_distribution: [],
      template_roles: [],
      question_dimensions: [],
    },
    // 后台配置类数据：岗位模板、题库、知识库文档、Prompt 版本、模型配置。
    configuration: { templates: [], questions: [], documents: [], prompts: [], models: [] },
    // loading/error 是典型的请求状态，用来做骨架屏、按钮禁用和错误提示。
    loading: false,
    error: "",
  }),
  actions: {
    async loadDashboard() {
      const requestSeq = ++dashboardRequestSeq;
      this.loading = true;
      this.error = "";
      // 使用 allSettled 并行请求：某个接口失败时，其余接口的数据仍然更新，
      // 避免单个 500 让整个后台页面变成空白。
      const results = await Promise.allSettled([
        apiGet("/api/platform/dashboard"),
        apiGet("/api/platform/charts"),
        apiGet("/api/platform/users"),
        apiGet("/api/platform/organizations"),
        apiGet("/api/platform/agent-runs"),
        apiGet("/api/platform/evaluations"),
        apiGet("/api/platform/configuration"),
        apiGet("/api/platform/interview-tasks"),
        apiGet("/api/platform/reports"),
      ]);
      if (requestSeq !== dashboardRequestSeq) {
        // 期间又发起了更新的一次刷新，本次旧结果直接丢弃。
        return;
      }
      const [dashboard, charts, users, organizations, runs, evaluations, configuration, tasks, reports] = results;
      const failures = [];
      if (dashboard.status === "fulfilled") {
        this.summary = dashboard.value.summary;
      } else {
        failures.push(dashboard.reason);
      }
      if (charts.status === "fulfilled") {
        this.charts = charts.value.charts || this.charts;
      } else {
        failures.push(charts.reason);
      }
      if (users.status === "fulfilled") {
        this.users = users.value.users || [];
      } else {
        failures.push(users.reason);
      }
      if (organizations.status === "fulfilled") {
        this.organizations = organizations.value.organizations || [];
      } else {
        failures.push(organizations.reason);
      }
      if (runs.status === "fulfilled") {
        this.runs = runs.value.runs || [];
      } else {
        failures.push(runs.reason);
      }
      if (evaluations.status === "fulfilled") {
        this.metrics = evaluations.value.metrics || [];
      } else {
        failures.push(evaluations.reason);
      }
      if (configuration.status === "fulfilled") {
        this.configuration = configuration.value;
      } else {
        failures.push(configuration.reason);
      }
      if (tasks.status === "fulfilled") {
        this.interviewTasks = tasks.value.tasks || [];
      } else {
        failures.push(tasks.reason);
      }
      if (reports.status === "fulfilled") {
        this.reports = reports.value.reports || [];
      } else {
        failures.push(reports.reason);
      }
      this.loading = false;
      if (failures.length) {
        const firstMessage = failures[0]?.message || "部分管理台数据加载失败。";
        this.error =
          failures.length === 1
            ? firstMessage
            : `${firstMessage}（共 ${failures.length} 个接口加载失败，其余数据已刷新）`;
      }
    },
    async createOrganization(name) {
      // 创建/修改类操作完成后重新 loadDashboard，保证页面显示的是后端最新数据。
      await apiPost("/api/platform/organizations", { name });
      await this.loadDashboard();
    },
    async updateRole(userId, role, organizationId) {
      // 角色更新属于管理员操作，后端会再次校验当前用户是否有 admin 权限。
      await apiPut(`/api/platform/users/${userId}/role`, {
        role,
        organization_id: organizationId || null,
      });
      await this.loadDashboard();
    },
    async createTemplate(payload) {
      // 新增岗位模板后，前台模拟面试的岗位列表也可以从后端刷新到最新配置。
      await apiPost("/api/platform/templates", payload);
      await this.loadDashboard();
    },
    async createQuestion(payload) {
      // 题库问题用于后续面试 Planner 和知识点覆盖追踪。
      await apiPost("/api/platform/questions", payload);
      await this.loadDashboard();
    },
    async createPrompt(payload) {
      // Prompt 版本用于管理不同业务链路的提示词，例如问答、追问、评分、报告。
      await apiPost("/api/platform/prompts", payload);
      await this.loadDashboard();
    },
  },
});
