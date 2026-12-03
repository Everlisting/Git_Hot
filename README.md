# 🔥 GitHot Radar

> **GitHub 仓库热点实时监测与历史归档面板**  
> 基于 Node.js 24 原生 SQLite、Express、SSE 实时推送与 React 19 + Tailwind CSS v4 构建的自托管 GitHub 热度追踪看板。

[![CI](https://github.com/Everlisting/Git_Hot/actions/workflows/ci.yml/badge.svg)](https://github.com/Everlisting/Git_Hot/actions/workflows/ci.yml)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D24.0.0-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

---

## ✨ 核心特性

- **四维度榜单全景追踪**
  - **昨日 Star 增长热度 Top 10**（`daily_growth`）：优先解析 GitHub Trending Daily 并批量调用 REST API 补全元信息；当 Trending 不可达时自动降级为 Search API + 本地昨日快照差分。
  - **当月 1 号至今热度增长 Top 10**（`mtd_growth`）：融合本月新建库精确增量、Trending Monthly 与本地月度差分，自动处理月初首日冷启动期。
  - **当月整体 Stars 排名双视图**（`sunday_monthly_rising` & `sunday_global_top`）：同时留存「当月新锐/活跃 Stars Top 10」与「GitHub 全站总 Stars Top 10 快照」，自动计算排名升降（`▲ / ▼ / NEW`）。
- **零编译 SQLite 历史持久化**
  - 直接使用 Node.js 24 内置 `node:sqlite`（`DatabaseSync` + WAL 模式），无需原生 C++ 编译依赖。
  - 完整记录每次榜单快照、仓库 Star/Fork 时间序列与任务执行日志。
- **定时调度与 SSE 实时推送**
  - 内置 `node-cron` 定时任务，默认每日 `09:00` 检索增长双榜、`09:30` 检索当月整体双榜，支持页面可视化修改 Cron / 时区并热重载。
  - 基于 Server-Sent Events（`/api/events`）实时广播抓取进度条、最新快照与 GitHub API 剩余配额。
- **历史回溯、两日 Diff 对比与趋势分析**
  - 支持按日期回看任意历史榜单、任意两日 Side-by-Side 排名对比，以及全库历史登榜次数搜索。
  - 点击任意仓库可滑出详情抽屉，查看 Recharts Star 增长曲线、README 首段摘录与完整登榜履历。
- **可选 AI 中文功能速览**
  - 支持任意 OpenAI 兼容接口（OpenAI / DeepSeek / 通义千问 / Ollama 等），基于描述 SHA-256 哈希永久缓存，不重复消耗 Token。
  - 兼容深度思考推理模型，支持在设置抽屉一键检测 GitHub API / Trending / AI 三通道连通性。
- **本机收藏夹 & 日报导出**
  - 免登录基于浏览器 `localStorage` 收藏仓库并追踪「收藏至今 Star 涨幅」，支持个人备注、跨标签页同步与 Markdown / JSON 备份导入导出。
  - 支持一键下载全局榜单 Markdown 日报与完整 JSON 快照。

---

## 🛠️ 技术栈

| 层级 | 技术选型 |
| :--- | :--- |
| **后端运行时** | Node.js 24+ (`node:sqlite`), TypeScript, Express 4, `node-cron`, `undici`, `cheerio` |
| **前端框架** | React 19, TypeScript, Vite 6, Tailwind CSS v4, Recharts, Motion, Radix UI, Lucide |
| **实时通信** | Server-Sent Events (SSE) |
| **存储引擎** | SQLite (WAL 模式，默认持久化至 `./data/githot.db`) |

---

## 🚀 快速开始

### 环境要求

- **Node.js `>= 24.0.0`**（使用原生 `node:sqlite` 模块）
- **npm `>= 10`**

### 1. 克隆并安装依赖

```bash
git clone https://github.com/Everlisting/Git_Hot.git
cd Git_Hot
npm run install:all
```

### 2. 配置环境变量（可选）

```bash
cp .env.example .env
```

所有配置也均可直接在 Web 界面右上角 **「设置」** 抽屉中可视化修改并热生效（Token 与 API Key 在接口返回时自动脱敏）。

| 变量名 | 默认值 | 说明 |
| :--- | :--- | :--- |
| `PORT` | `3001` | 后端与生产模式监听端口 |
| `DB_PATH` | `./data/githot.db` | SQLite 数据库文件路径 |
| `GITHUB_TOKEN` | _(空)_ | GitHub Personal Access Token（配置后 API 配额由 60/时提升至 5,000/时） |
| `HTTP_PROXY` | _(空)_ | 可选 HTTP 代理（如 `http://127.0.0.1:7890`），用于直连受限时解锁 Trending 页面 |
| `TIMEZONE` | `Asia/Shanghai` | IANA 时区，用于定时调度与统计日期切分 |
| `DAILY_CRON` | `0 9 * * *` | 每日增长榜（昨日增长 + 本月至今）定时表达式 |
| `SUNDAY_CRON` | `30 9 * * *` | 每日整体双榜（当月新锐 + 全站总榜）定时表达式 |
| `AI_ENABLED` | `false` | 是否启用 AI 中文功能速览 |
| `AI_API_BASE_URL` | `https://api.openai.com/v1` | OpenAI 兼容 API Base URL |
| `AI_API_KEY` | _(空)_ | AI 接口密钥 |
| `AI_MODEL` | `gpt-4o-mini` | 模型名称（如 `gpt-4o-mini`、`deepseek-chat`） |

### 3. 运行项目

**开发模式（前后端热更新）：**

```bash
npm run dev
```

- 前端面板：`http://localhost:5173`
- 后端接口：`http://localhost:3001`

**生产模式（单端口托管前后端）：**

```bash
npm run build
npm start
```

启动后直接访问 `http://localhost:3001`（首次启动且数据库为空时，会自动触发一次预热抓取）。

---

## 🐳 Docker 部署

```bash
cp .env.example .env
docker compose up -d --build
```

默认将容器内 `/app/data` 挂载到宿主机 `./data` 目录，确保 SQLite 历史快照与配置持久化，访问 `http://localhost:3001` 即可使用。

---

## 📡 主要 API 端点

| 方法 | 路径 | 说明 |
| :--- | :--- | :--- |
| `GET` | `/api/health` | 健康检查与当前 SSE 在线客户端数 |
| `GET` | `/api/dashboard/latest` | 获取最新四榜快照、统计概览、调度状态与 API 配额 |
| `POST` | `/api/jobs/run` | 手动触发检索任务（`scope`: `all` / `daily_all` / `daily_growth` / `mtd_growth` / `sunday`） |
| `GET` | `/api/jobs/logs` | 查询定时与手动检索执行日志 |
| `GET` | `/api/events` | SSE 实时事件流（`connected` / `job:start` / `job:progress` / `snapshot:created` / `job:complete`） |
| `GET` | `/api/history/dates` | 查询各榜单可用历史快照日期 |
| `GET` | `/api/history/snapshot` | 按类别与日期（或快照 ID）获取历史快照 |
| `GET` | `/api/history/compare` | 对比同一榜单任意两个日期（`dateA` vs `dateB`）的排名变化 |
| `GET` | `/api/history/search` | 按关键词、语言、榜单检索历史登榜仓库及上榜次数 |
| `GET` | `/api/repos/:owner/:name` | 获取仓库详情、README 摘录、Star 走势与登榜履历 |
| `POST` | `/api/repos/:owner/:name/summarize` | 手动触发或重新生成指定仓库的 AI 中文摘要 |
| `GET` / `PUT` | `/api/settings` | 读取（脱敏）或更新系统配置并热重载定时调度 |
| `POST` | `/api/settings/test` | 一键检测 GitHub API、Trending 与 AI 接口连通性 |
| `GET` | `/api/export` | 导出日报（`?format=markdown` 或 `?format=json`，可选 `&date=YYYY-MM-DD`） |

---

## 🧪 开发脚本与测试

```bash
npm run typecheck   # 前后端 TypeScript 类型检查
npm test            # 运行后端单元测试与 API/SSE 端到端测试
npm run build       # 构建前后端生产产物
```

---

## 📁 项目结构

```text
Git_Hot/
├── client/                 # React 19 + Vite 6 + Tailwind CSS v4 前端面板
│   ├── public/             # 静态资源 (favicon.svg)
│   └── src/
│       ├── components/     # 看板、榜单卡片、历史归档、收藏夹、详情/设置抽屉
│       ├── hooks/          # SSE 实时订阅与本机收藏夹 Hook
│       └── lib/            # API 封装与格式化工具
├── server/                 # Node.js 24 + Express 后端引擎
│   ├── src/
│   │   ├── db/             # 原生 SQLite 建表与数据访问层
│   │   ├── routes/         # REST API 与 SSE 路由
│   │   └── services/       # 抓取、排名引擎、定时调度、AI 摘要与代理请求
│   └── tests/              # 自动化单元测试与端到端 API 测试
├── .github/workflows/      # GitHub Actions CI 工作流
├── Dockerfile              # 多阶段生产容器镜像
├── docker-compose.yml      # 一键容器编排配置
└── .env.example            # 环境变量示例
```

---

## 📄 开源协议

本项目基于 [MIT License](./LICENSE) 开源。
