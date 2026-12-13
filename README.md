# ai_agent_learn

AI Agent 全栈学习与实战仓库，涵盖 **LangChain / LangGraph / DeepAgents**、**RAG 与知识图谱（Milvus / Elasticsearch / Neo4j）**、**多模态与语音（ASR / TTS / 图像生成）**、**Agent 可观测性与评测（LangSmith / Langfuse）** 以及基于 **NestJS + React** 的综合实战项目。

## 学习课程

本项目初期基于以下课程展开学习与实践，后续逐步扩展了全栈实战模块：

- **AI Agent 完整学习课程** - 由 [QuarkGluonPlasma](https://github.com/QuarkGluonPlasma) 提供
- **课程源码仓库**: [ai-agent-course-code](https://github.com/QuarkGluonPlasma/ai-agent-course-code)

---

## 项目模块总览

仓库按主题拆分为多个独立子项目（各子项目通常自带独立的 `package.json`、`.env.example` 或 `docker-compose.yml`）：

### 1. LangChain 基础与核心能力

| 目录 | 说明 | 核心技术 / 内容 |
| --- | --- | --- |
| [01-tool-test](./01-tool-test) | LangChain 基础与工具调用 | OpenAI / Anthropic 接入、文件/命令工具、本地 MCP Server、`@langchain/mcp-adapters`、React Todo 示例 |
| [06-prompt-template-test](./06-prompt-template-test) | Prompt 模板编排 | `PromptTemplate`、`ChatPromptTemplate`、`FewShot`、`ExampleSelector`、`MessagesPlaceholder`、`PipelinePromptTemplate` |
| [05-output-parser-test](./05-output-parser-test) | 结构化输出解析 | `JsonOutputParser`、`StructuredOutputParser`、`withStructuredOutput`、Tool Calls 参数解析 |
| [07-runnable-test](./07-runnable-test) | Runnable 链式编排 | LCEL / Runnable 写法对比与实践 |
| [04-memory-test](./04-memory-test) | 对话记忆基础 | 滑动窗口消息截断、本地 JSON 历史持久化、结合 Milvus 的历史记忆 |

### 2. RAG、检索与文档解析

| 目录 | 说明 | 核心技术 / 内容 |
| --- | --- | --- |
| [02-rag-test](./02-rag-test) | RAG 基础与文本切分 | 文档加载（Cheerio）、`Character` / `RecursiveCharacter` / `Token` / Code / Markdown / LaTeX 切分器、Tiktoken |
| [03-milvus-test](./03-milvus-test) | Milvus 向量库实战 | Milvus 增删改查、EPUB 电子书分块入库与 RAG 问答 |
| [15-advanced-rag](./15-advanced-rag) | 进阶 RAG（Agentic RAG） | 基于 LangGraph + Milvus 的 Query Router、Multi-Hop 多跳检索、Web Fallback |
| [18-neo4j-graphrag](./18-neo4j-graphrag) | 图数据库与 GraphRAG | Neo4j Cypher 实践、LangGraph + Neo4j GraphRAG |
| [31-mineru-test](./31-mineru-test) | MinerU 文档解析 Demo | `axios` 调用 MinerU Agent 免 Token 解析与 Precise v4（单文件上传 / URL / 批量任务） |

### 3. Agent 框架、工作流与长期记忆

| 目录 | 说明 | 核心技术 / 内容 |
| --- | --- | --- |
| [14-langgraph-test](./14-langgraph-test) | LangGraph 状态机编排 | 基础图、条件路由、循环重试、Memory/SQLite Checkpointer、Human-in-the-loop `interrupt`、Multi-Agent Supervisor |
| [20-deepagents-test](./20-deepagents-test) | DeepAgents 中间件实验 | `deepagents`、`createMiddleware` 生命周期钩子（`beforeAgent` / `beforeModel` / `afterModel` / `afterAgent`） |
| [21-deep-research-assistant](./21-deep-research-assistant) | 深度研究助手 | DeepAgents 主从协作（`researcher` 子代理）、`@langchain/quickjs` 代码沙箱、联网搜索与调研报告输出 |
| [25-mem0-test](./25-mem0-test) | Mem0 长期记忆 | `mem0ai` 本地 API、Scoped Memory、混合检索与 Redis 记忆代理 |

### 4. 可观测性与评测

| 目录 | 说明 | 核心技术 / 内容 |
| --- | --- | --- |
| [19-langsmith-test](./19-langsmith-test) | LangSmith 追踪与评测 | `langsmith`、`openevals` 评测、Milvus RAG Agent CLI |
| [30-langfuse-test](./30-langfuse-test) | Langfuse Trace 与评测 | OpenTelemetry + `@langfuse/langchain` 全链路追踪、`dataset.runExperiment` 离线评测 |

### 5. 多模态与语音交互

| 目录 | 说明 | 核心技术 / 内容 |
| --- | --- | --- |
| [28-multi-modal-agent](./28-multi-modal-agent) | 多模态理解示例 | DashScope OpenAI 兼容接口实现图像、音频、视频理解及 STS 临时凭证获取 |
| [10-tts-stt-test](./10-tts-stt-test) | 语音合成与识别脚本 | WebSocket 流式 TTS 语音合成、ASR 语音识别及联合测试 |

### 6. 基础设施与中间件实验

| 目录 | 说明 | 核心技术 / 内容 |
| --- | --- | --- |
| [17-es-test](./17-es-test) | Elasticsearch 实验 | Docker Compose 部署、索引创建与 CRUD 操作、配套学习笔记 |
| [22-pgsql-test](./22-pgsql-test) | PostgreSQL 实验 | Docker Compose、Users / Conversations / Messages 建表与基础查询 |
| [24-redis-test](./24-redis-test) | Redis 实验 | Redis 核心数据类型手册、Docker 环境及 DeepAgents + Redis 记忆集成 |
| [27-rabbitmq-test](./27-rabbitmq-test) | RabbitMQ 消息队列 | `amqplib` 四种交换机模式（Fanout / Direct / Topic / Headers） |
| [26-oss-test](./26-oss-test) | 对象存储上传实验 | 阿里云 OSS（`ali-oss`）、AWS S3 SDK（`@aws-sdk/client-s3`）、MinIO 上传示例 |

### 7. NestJS 后端与全栈实战

| 目录 | 说明 | 核心技术 / 内容 |
| --- | --- | --- |
| [08-hello-nest-langchain](./08-hello-nest-langchain) | NestJS + LangChain 入门 | NestJS 集成 `@langchain/openai` 与 SSE 流式响应测试页 |
| [23-typeorm-pg-crud](./23-typeorm-pg-crud) | NestJS + TypeORM + PG | 会话/消息 CRUD 与语义检索接口 |
| [16-nest-dockerfile-test](./16-nest-dockerfile-test) | NestJS Docker 编排 | TypeORM + MySQL 的开发/生产多阶段 `Dockerfile` 与 Compose 配置 |
| [09-cron-job-tool](./09-cron-job-tool) | 定时任务 AI Agent | `@nestjs/schedule` + `cron` 定时任务、邮件工具、联网搜索、用户 CRUD 工具与 SSE 测试 |
| [11-asr-and-tts-nest-service](./11-asr-and-tts-nest-service) | 语音助手后端服务 | ASR 语音识别 + LangChain AI 对话 + WebSocket TTS 语音合成双通道流式 |
| [29-ai-canvas](./29-ai-canvas) | AI 画布服务 | DashScope 图像生成、阿里云 OSS 签名直传与图片记录管理 |
| [12-agui-backend](./12-agui-backend) | AG-UI 后端 | NestJS + Vercel AI SDK（`ai` / `@ai-sdk/langchain`）流式对话与工具调用 |
| [13-agui-frontend](./13-agui-frontend) | AG-UI 前端 | React 19 + Vite + Tailwind CSS + `@ai-sdk/react` + Streamdown（代码/Mermaid 渲染） |
| [32-knowledge-hub-backend](./32-knowledge-hub-backend) | 企业级 AI 知识库后端 | NestJS 全栈知识库系统（详见下方说明） |
| [33-knowledge-hub-frontend-react](./33-knowledge-hub-frontend-react) | 知识库前端（React 19） | React 19 + Vite + Ant Design 6 + `@ai-sdk/react` + ECharts + KaTeX |
| [34-knowledge-hub-frontend-vue](./34-knowledge-hub-frontend-vue) | 知识库前端（Vue 3） | Vite + Ant Design Vue + `@ai-sdk/vue` + unified/rehype 渲染 |

#### 重点项目：`32-knowledge-hub-backend`

面向企业知识管理与智能问答场景的后端服务，集成多套存储与检索基础设施：

- **多数据库与中间件**：PostgreSQL（pgvector）、MongoDB、Redis、RabbitMQ、Elasticsearch（内置 IK 中文分词）、Neo4j（APOC）、RustFS（S3 兼容对象存储）。
- **多格式文档解析**：支持 PDF、DOCX、PPTX、XLSX 解析并转换为 Markdown。
- **权限与审核流**：JWT 认证、RBAC 角色/权限树、团队树管理、邮箱激活与密码重置、文档发布审核流（支持免审开关）。
- **异步知识管线**：基于 RabbitMQ 驱动文档分块向量化（RAG）、Elasticsearch 全文建索引与 LLM 实体关系抽取（KG 知识图谱）。
- **混合检索与流式问答**：BM25 关键词检索 + 向量检索 → RRF 融合 → Rerank 精排，结合引用溯源实现 SSE 流式智能问答。

---

## 环境要求与快速开始

### 环境要求

- **Node.js**: 22.x
- **包管理器**: `pnpm`（多数子项目使用 `pnpm-lock.yaml`；`31-mineru-test` 可使用 `npm` 或 `pnpm`）
- **Docker / Docker Compose**: 用于启动 PostgreSQL、Milvus、Elasticsearch、Redis、RabbitMQ、Neo4j 等本地依赖服务

### 通用运行步骤

1. 进入具体子项目目录并安装依赖：

```bash
cd <subproject-dir>
pnpm install
```

2. 按子项目中的 `.env.example` 创建 `.env` 并填入模型 API Key（如 OpenAI 兼容接口 / DashScope / Anthropic 等）：

```bash
cp .env.example .env
```

3. 若子项目包含 `docker-compose.yml`，先启动依赖容器：

```bash
docker compose up -d
```

4. 运行脚本或启动服务：

```bash
# 运行独立 .mjs 示例脚本
node src/<script-name>.mjs

# 启动 NestJS 后端（以具体 package.json 为准）
pnpm run start:dev

# 启动 Vite 前端（如 13-agui-frontend）
pnpm run dev
```

> **提示**：各子项目的详细接口、环境变量与调试说明，请直接参考对应目录下的 `README.md`、`.env.example` 及 `curl*.md` 文档。

---

## Git 提交规范

采用 [Conventional Commits](https://www.conventionalcommits.org/) 规范：

- `feat`: 新功能或新增学习示例
- `fix`: 修复缺陷
- `docs`: 文档与示例配置更新
- `refactor`: 代码重构
- `test`: 测试用例
- `chore`: 构建、依赖或杂项变更

## 许可证

ISC
