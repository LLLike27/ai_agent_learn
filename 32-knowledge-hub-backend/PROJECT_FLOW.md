# Knowledge Hub Backend 项目学习指南与全流程总览

这份文档帮你先从全局把 `knowledge-hub-backend` 的**技术架构、存储分工、权限体系、核心业务流、异步知识管线、Agentic RAG 问答流**串起来，方便你后续按模块精读源码。

---

## 一、建议的学习方式（怎么啃这个项目最高效）

这个项目麻雀虽小、五脏俱全，涵盖了 **NestJS 工程架构 + 多模存储 + 异步消息管线 + 混合检索 + Agentic RAG + 可观测/评测**。建议分 **4 个阶段** 学，不要一上来就扎进几百行的 Service 里：

1. **第 1 阶段：搭骨架与请求链路（1~2 天）**
   - 先看应用怎么启动、全局中间件/管道/守卫怎么拦请求、JWT 和 RBAC 怎么把用户身份塞进 `request.user`。
   - 重点看：`src/main.ts`、`src/app.module.ts`、`src/auth/*`、`src/document/document-access.ts`。
2. **第 2 阶段：文档 CRUD 与审核流（2 天）**
   - 搞懂为什么要 **PostgreSQL 存元数据 + MongoDB 存正文 + RustFS 存文件/图片**，以及文档的 4 种状态（草稿/待审/已发布/归档）怎么流转。
   - 重点看：`src/document/document.controller.ts`、`src/document/document.service.ts`、`src/document/document-review.service.ts`、`src/document/parser/*`。
3. **第 3 阶段：发布后异步知识管线（2~3 天）**
   - 理解为什么文档发布后不直接同步写 ES/Neo4j，而是通过 **RabbitMQ** 拆成 3 条异步管线并行消费：**RAG 向量块**、**ES 全文搜索**、**Neo4j 知识图谱**。
   - 重点看：`src/mq/*`、`src/pipeline/*`。
4. **第 4 阶段：混合检索 + Agentic RAG + 记忆与评测（3~4 天）**
   - 先看纯检索 `/rag/search`（BM25 + kNN → RRF 融合 → Rerank 精排）。
   - 再看流式问答 `/ai/chat/stream`：意图分类 → 短期记忆(Redis) + 长期记忆(Mem0) → Agent 并行调知识库与图谱 → 切题评估 → 不足则改写再查 → 按需联网 → SSE 流式输出。
   - 最后看可观测与自动化评测：`src/observability/langfuse.ts` 与 `src/ai/eval/*`。

> **关于代码注释的建议**：项目里业务核心 Service（如 `document.service.ts`、`pipeline.orchestrator.ts`、`chat-query-rewrite.service.ts` 等）原本已有较好注释；本轮已先为你补齐**启动入口、根模块、鉴权守卫装配、RabbitMQ 拓扑、Langfuse 链路和流式 Agent 主控**等“骨架与接线处”的注释。后续你学到哪个具体模块（例如 `user`、`team`、`document-social`、`graph-build` 细节）觉得需要逐行拆解，可以再按模块补充。

---

## 二、整体架构与存储分工

### 1. 架构全景图

```mermaid
flowchart TB
    Client[前端 / 客户端] -->|HTTP / SSE| Nest[NestJS API Server]

    subgraph Auth[全局鉴权层 APP_GUARD]
        G1[JwtAuthGuard 验签] --> G2[RolesGuard 角色校验] --> G3[PermissionsGuard 权限码校验]
    end

    Nest --> Auth
    Auth --> Biz[业务模块: Auth / User / Team / Document / Search / Graph / AI / Notification]

    subgraph Storage[多模数据与存储]
        PG[(PostgreSQL 16\n用户/角色/团队/文档元数据/审核/会话/消息)]
        Mongo[(MongoDB 7\n文档 Markdown 正文)]
        Redis[(Redis 7\n短期对话热窗口 / 验证码)]
        RustFS[(RustFS S3\n原始文件 & PDF 提取图片)]
        ES[(Elasticsearch 8.17 + IK\nkh_document 全文 / kh_chunk 向量块)]
        Neo4j[(Neo4j + APOC\n知识图谱 文档-块-实体-关系)]
    end

    subgraph Async[异步消息与管线]
        MQ[[RabbitMQ\nrag / search / kg 3条队列]]
    end

    subgraph External[外部 AI 与能力服务]
        MinerU[MinerU API\nPDF/Office 精准转 Markdown]
        LLM[DashScope / OpenAI 兼容 LLM & Embedding & Rerank]
        Mem0[Mem0\n跨会话/会话级长期记忆]
        Bocha[Bocha Web Search\n联网搜索]
        Langfuse[Langfuse + OTel\n调用追踪与评测]
    end

    Biz --> PG & Mongo & Redis & RustFS
    Biz -->|发布/归档/删除| MQ
    MQ --> Pipeline[PipelineOrchestrator]
    Pipeline --> ES & Neo4j & LLM
    Biz --> MinerU & LLM & Mem0 & Bocha & ES & Neo4j
    Nest -.-> Langfuse
```

### 2. 为什么要用这么多存储？（各自职责）

| 组件 | 存放什么数据 | 为什么选它 / 关联键 |
| --- | --- | --- |
| **PostgreSQL** (`init-scripts/postgresql/init.sql`) | 用户、角色、权限、团队、文档元数据(`kh_document`)、审核(`kh_document_review`)、版本、评论/点赞/收藏/分享、AI 会话(`kh_ai_session`)与消息(`kh_ai_message`)、通知 | 强事务、关系查询、RBAC 与 ACL 过滤；主键均用 **雪花 ID (`BIGINT`)** |
| **MongoDB** (`document_content`) | 文档的 Markdown 正文、字数、摘要预览 | 正文通常很大，与高频列表查询的元数据表分离；通过 `kh_document.content_id` ↔ Mongo `_id` 双向关联 |
| **RustFS (S3)** | 上传解析时提取出来的图片（如 PDF 里的图表） | 兼容 S3 协议，生成可访问 URL 回写进 Markdown，避免把二进制塞进数据库 |
| **Redis** | 1) AI 对话**短期记忆热窗口**（最近 N 条消息）<br>2) 邮箱激活 / 密码重置验证码及冷却标记 | 读写快、原生支持 TTL 过期 |
| **Elasticsearch (带 IK 分词)** | 1) `kh_document`：整篇文档关键词全文检索<br>2) `kh_chunk`：切分后的段落文本 + `dense_vector` 向量 | 同时支撑传统全文检索（BM25）与 RAG 向量检索（kNN） |
| **Neo4j** | `(KnowledgeDocument)-[:HAS_CHUNK]->(DocumentChunk)-[:MENTIONS]->(KnowledgeEntity)` 及 `RELATED_TO` | 表达制度/人/系统之间的实体关系图谱，支持前端力导向图与问答图谱辅助 |
| **RabbitMQ** | 文档发布 / 归档 / 删除后的异步任务消息 | 解耦“发布接口响应”与耗时的“分块/向量化/LLM 抽实体”流程 |

---

## 三、全局请求链路与双层权限控制

### 1. HTTP 请求进入后端后的执行顺序

1. `main.ts` 启动时配置了全局 `ValidationPipe`（`whitelist: true` 自动剥离 DTO 未声明字段，`forbidNonWhitelisted: true` 拒绝多余字段，`transform: true` 自动类型转换）。
2. 全局守卫（在 `src/auth/auth.module.ts` 通过 `APP_GUARD` 按顺序注册）：
   - **① `JwtAuthGuard`**：检查控制器/方法是否有 `@Public()`；没有则调用 `JwtStrategy` 从 `Authorization: Bearer <token>` 解析 JWT，校验 `payload.type === 'access'`，再查库组装 `AuthUser`（包含 `userId`、`roles`、`permissions`、`teamIds`）挂到 `request.user`。
   - **② `RolesGuard`**：若接口标了 `@Roles(...)`，要求 `request.user.roles` 命中其一。
   - **③ `PermissionsGuard`**：若接口标了 `@RequirePermission(...)`，`ROLE_ADMIN` 直接放行，否则校验 `request.user.permissions`。

### 2. 文档级可见性（ACL）如何贯穿 3 套数据库？

即使有接口权限，普通用户也不能看别人的私有草稿或非本团队文档。规则统一收口在 `src/document/document-access.ts`：
- **谁能看全部**：`ROLE_ADMIN` 或 `ROLE_REVIEWER`（`unrestricted: true`）。
- **普通用户能看哪些**：`自己写的（authorId === userId）` ∪ `已发布且公开（isPublic = true）` ∪ `已发布且属于自己所在团队（teamId ∈ teamIds）`。
- **三端统一过滤**：
  - **PostgreSQL**：`DocumentService.findAll` 拼 SQL 条件；`canReadDocument()` 在详情/互动时校验。
  - **Elasticsearch**：`esVisibilityFilter()` 拼成 ES `bool.filter`（只过滤不参与相关性打分），在 `kh_document` 和 `kh_chunk` 搜索时共用。
  - **Neo4j**：`neo4jDocumentAccessWhere()` 生成 Cypher `WHERE` 子句，确保图谱检索与全景视图也不越权。

---

## 四、核心流程 1：文档上传解析与生命周期

### 1. 文件上传解析流程（`POST /documents/upload/parse`）

1. `DocumentController.uploadAndParse` 通过 Multer 接收文件（上限 200MB）。
2. `FileParserService.parse` 按扩展名分流：
   - `.txt` / `.md`：直接按 UTF-8 读取本地文本。
   - `.pdf` / 图片 / Word / PPT / Excel：走 `MineruParser`：
     1. 调用 MinerU `/api/v4/file-urls/batch` 申请上传链接；
     2. `PUT` 文件上去触发 MinerU 异步解析；
     3. 轮询任务直到拿到结果 `full_zip_url`，下载 zip；
     4. 读取 `full.md`，把 zip 中 `images/` 下的图片上传到 **RustFS**，将 Markdown 里的相对图片路径替换成可访问 URL。
3. 得到清洗后的 Markdown 后，调用 `DocumentService.create` 创建**草稿**（先写 MongoDB 正文拿 `_id`，再写 PostgreSQL 元数据并记录初始版本 `v1`；如果 PG 写入失败会补偿删掉刚写的 Mongo 记录）。

### 2. 状态流转与审核流程

```mermaid
stateDiagram-v2
    [*] --> Draft: 创建文档 / 上传解析
    Draft --> PendingReview: PUT /publish (需审核) 或 POST /reviews/submit
    Draft --> Published: PUT /publish (DOCUMENT_REQUIRE_APPROVAL=false)
    PendingReview --> Published: POST /reviews/tasks/:taskId/approve\n(写入 kh_document_review + 投递 MQ 建索引)
    PendingReview --> Draft: POST /reviews/tasks/:taskId/reject\n(退回草稿，写驳回意见)
    Published --> PendingReview: 编辑再提审 (先清旧索引)
    Published --> Draft: PUT /save-draft (下架编辑，先清索引)
    Published --> Archived: PUT /archive (归档，先清索引)
    Archived --> Published: PUT /publish (重新上架)
```

> 关键点：只要文档处于 **Draft / PendingReview / Archived**，就不会出现在 ES 搜索、RAG 向量库和图谱里；只有变成 **Published** 才会触发索引构建，离开 Published（下架、归档、删文、已发布再提审）都会触发清理索引。

---

## 五、核心流程 2：发布后异步知识管线（RabbitMQ → Pipeline）

文档发布成功后，`DocumentService` / `DocumentReviewService` 调用 `DocumentPipelinePublisher.afterPublish(doc)`，**并行往 RabbitMQ 3 个 Topic Exchange 发消息**（注意：发消息失败只打日志，不回滚文档已发布状态）。

```mermaid
flowchart LR
    Pub[DocumentPipelinePublisher\n发布成功 / 归档删除] -->|rag.reindex.exchange| Q1[(kh.rag.reindex.queue)]
    Pub -->|search.index.exchange| Q2[(kh.search.index.queue)]
    Pub -->|kg.graph.exchange| Q3[(kh.kg.graph.queue)]

    Q1 --> C[DocumentPipelineConsumer]
    Q2 --> C
    Q3 --> C

    C --> O[PipelineOrchestrator]

    O -->|RAG| R1[清旧块 → ChunkingService\n512 tokens / 64 overlap\n继承 Markdown 标题] --> R2[EmbeddingService\n批量向量化 1024维] --> R3[(ES: kh_chunk)]
    O -->|Search| S1[拉 PG 元数据 + Mongo 全文] --> S2[(ES: kh_document)]
    O -->|KG| K1[ChunkingService 分块] --> K2[ExtractionService\nLLM 结构化抽取实体与关系] --> K3[(Neo4j\nDocument/Chunk/Entity)]
```

**为什么这样设计？**
- **两条 ES 索引各司其职**：`kh_document` 存整篇文档，给 `/search` 做标题/正文关键词搜索；`kh_chunk` 存切碎的段落 + 向量，给 RAG 精准召回段落。
- **可见性热更新优化**：如果一篇**已发布**文档只修改了 `isPublic` 或 `teamId`（正文没变），`DocumentService.update` 会直接调用 `PipelineOrchestrator.updateVisibility(doc)`，只原地更新 ES/Neo4j 的可见性字段，**不重跑耗时的 Embedding 和 LLM 抽实体**。
- **消费容错**：`RabbitMqService.bindConsumers` 处理成功 `ack`，抛错则 `nack(msg, false, false)`（不重回原队列，防止毒消息死循环卡死消费者）。

---

## 六、核心流程 3：混合检索与 Agentic RAG 对话

### 1. 混合检索（`POST /rag/search` → `HybridRetrievalService`）

不调用大模型生成回答，只返回最相关的文档块：
1. **Query 向量化**：`EmbeddingService.embed(query)`（若向量化失败，自动降级为纯关键词检索）。
2. **双路召回 + RRF 粗排**（`VectorIndexService.searchHybrid`）：
   - 一路走 ES **BM25** 关键词匹配（标题权重更高）；
   - 一路走 ES **kNN** 向量相似度检索；
   - 两路都带上 `esVisibilityFilter(scope)` 权限过滤；
   - 在服务端用 **RRF（Reciprocal Rank Fusion）** 公式融合排序。
3. **精排与截断**（`RerankerService`）：
   - 调用 DashScope `qwen3-rerank` 对候选块重新打 `relevance_score`（失败则降级用 RRF 顺序）；
   - 过滤掉低于 `RAG_MIN_SCORE`（默认 `0.4`）的噪声块，返回 `topK`。

### 2. 流式 Agentic RAG 对话（`POST /ai/chat/stream` → `AiStreamService`）

这是整个项目 AI 部分的核心，使用 **Vercel AI SDK (`createUIMessageStream`) + LangChain (`createAgent`)** 实现“一边思考/调工具、一边向前端推自定义过程卡 + 文字流”：

```mermaid
sequenceDiagram
    participant U as 前端
    participant S as AiStreamService
    participant Mem as Redis(短) & Mem0(长)
    participant QR as QueryRewriteService
    participant Agent as LangChain Agent
    participant Tools as 知识库 / 图谱 / 联网

    U->>S: POST /ai/chat/stream (messages, sessionId)
    S->>U: data-session (创建或更新会话)
    S->>Mem: 读 Redis 短期记忆(miss则从PG回填)
    par 并行准备
        S->>Mem: Mem0 搜索 user/session 长期记忆
        S->>QR: classify() 意图识别 + 消解指代 + 抽图谱短实体词
    end
    S->>U: data-intent (推给前端过程条)

    S->>Agent: 注入 长期记忆SystemMsg + 短期历史 + 当前问题
    Note over Agent,Tools: 若允许查库与图谱，要求首次并行调用
    Agent->>Tools: retrieve_knowledge(query) + retrieve_graph(entities)
    Tools-->>S: retrieveAndGrade() 混合检索 + gradeHits() 评估切题
    S->>U: data-eval / data-retrieve / data-graph

    alt eval.ok == false (未命中或不切题)
        Agent->>Tools: rewrite_query() 换一种问法
        Agent->>Tools: 第二次 retrieve_knowledge(newQuery) (最多2次)
    end

    alt 两次仍不足 且 意图允许联网 (web / kb_then_web)
        Agent->>Tools: web_search() (Bocha 搜索公开网页)
    end

    Agent-->>U: 流式输出思考(reasoning) 与回答正文(带 [1][2] 引用)
    S->>Mem: onFinish: 问答落库 PG + 更新 Redis + 异步分类写入 Mem0
```

**这里面有 4 个非常值得学的工程细节**：
1. **5 种意图路由**（`chat-query-rewrite.service.ts`）：`chitchat`（闲聊）、`profile`（个人偏好）、`kb`（只查库+图）、`web`（纯联网）、`kb_then_web`（先查库不足再联网）。闲聊和个人偏好**根本不挂载检索工具**，避免“你好”也去查一遍知识库。
2. **知识库与图谱并行，但定位清晰**：知识库提供制度原文与 `[n]` 引用；图谱（`retrieve_graph`）用短实体名查实体关系，**只作关系线索，不能当制度原文**。
3. **AsyncLocalStorage 隔离**（`invokeIsolated` in `chat-query-rewrite.service.ts`）：工具内部调用 `gradeHits` / `rewriteAfterRetrieve` 时，必须清掉外层流式 `callbacks`，否则评估用的内部 JSON 会泄漏到前端回答文本流里！
4. **短期 + 双层长期记忆**：
   - 短期记忆（Redis）：只存纯净的 `HumanMessage` / `AIMessage` 对话原文，不存检索出来的长篇资料；
   - 长期记忆（Mem0）：回答结束后由分类器异步判断本轮是否有新事实需要沉淀到 `user` 层（跨会话偏好/身份）或 `session` 层（当前会话临时约束），严格禁止把制度条文写进 `user` 画像。

---

## 七、源码精读文件清单（按推荐阅读顺序）

| 阶段 | 文件 | 重点看什么 |
| --- | --- | --- |
| **1. 启动与全局配置** | [main.ts](file:///D:/Developer/knowledge-hub/knowledge-hub-backend/src/main.ts) | Langfuse OTel 初始化、CORS、全局 `ValidationPipe` |
| | [app.module.ts](file:///D:/Developer/knowledge-hub/knowledge-hub-backend/src/app.module.ts) | 所有数据库、邮箱、业务模块的装配关系 |
| **2. 认证与权限** | [auth.module.ts](file:///D:/Developer/knowledge-hub/knowledge-hub-backend/src/auth/auth.module.ts) | 3 个全局 `APP_GUARD` 的注册与顺序 |
| | [jwt-auth.guard.ts](file:///D:/Developer/knowledge-hub/knowledge-hub-backend/src/auth/jwt-auth.guard.ts) / [jwt.strategy.ts](file:///D:/Developer/knowledge-hub/knowledge-hub-backend/src/auth/jwt.strategy.ts) | `@Public()` 放行与 JWT 解析出 `AuthUser` |
| | [document-access.ts](file:///D:/Developer/knowledge-hub/knowledge-hub-backend/src/document/document-access.ts) | 一份权限规则如何同时翻译成 PG / ES / Neo4j 条件 |
| **3. 文档与解析** | [document.controller.ts](file:///D:/Developer/knowledge-hub/knowledge-hub-backend/src/document/document.controller.ts) | 所有文档与审核 REST 接口定义 |
| | [document.service.ts](file:///D:/Developer/knowledge-hub/knowledge-hub-backend/src/document/document.service.ts) | Mongo + PG 双写补偿、版本记录、发布/下架/归档逻辑 |
| | [document-review.service.ts](file:///D:/Developer/knowledge-hub/knowledge-hub-backend/src/document/document-review.service.ts) | 提审、通过、驳回状态机 |
| | [file-parser.service.ts](file:///D:/Developer/knowledge-hub/knowledge-hub-backend/src/document/parser/file-parser.service.ts) / [mineru.parser.ts](file:///D:/Developer/knowledge-hub/knowledge-hub-backend/src/document/parser/mineru.parser.ts) | MinerU 解析、zip 解包与图片转存 RustFS |
| **4. MQ 与知识管线** | [rabbitmq.service.ts](file:///D:/Developer/knowledge-hub/knowledge-hub-backend/src/mq/rabbitmq.service.ts) | Exchange/Queue 拓扑声明、消息 ack/nack 机制 |
| | [document-pipeline.publisher.ts](file:///D:/Developer/knowledge-hub/knowledge-hub-backend/src/mq/document-pipeline.publisher.ts) / [document-pipeline.consumer.ts](file:///D:/Developer/knowledge-hub/knowledge-hub-backend/src/mq/document-pipeline.consumer.ts) | 发布/取消发布事件如何解耦派发与消费 |
| | [pipeline.orchestrator.ts](file:///D:/Developer/knowledge-hub/knowledge-hub-backend/src/pipeline/pipeline.orchestrator.ts) | 3 条管线总编排 + 可见性增量更新 |
| | [chunking.service.ts](file:///D:/Developer/knowledge-hub/knowledge-hub-backend/src/pipeline/chunking.service.ts) / [vector-index.service.ts](file:///D:/Developer/knowledge-hub/knowledge-hub-backend/src/pipeline/vector-index.service.ts) | Markdown 分块策略、ES `kh_chunk` 混合检索实现 |
| | [extraction.service.ts](file:///D:/Developer/knowledge-hub/knowledge-hub-backend/src/pipeline/extraction.service.ts) / [graph-build.service.ts](file:///D:/Developer/knowledge-hub/knowledge-hub-backend/src/pipeline/graph-build.service.ts) | LLM 实体关系抽取与 Neo4j 建图/检索 |
| **5. 检索与 AI 问答** | [hybrid-retrieval.service.ts](file:///D:/Developer/knowledge-hub/knowledge-hub-backend/src/ai/hybrid-retrieval.service.ts) / [reranker.service.ts](file:///D:/Developer/knowledge-hub/knowledge-hub-backend/src/ai/reranker.service.ts) | 混合召回 → RRF → Rerank → 分数阈值过滤 |
| | [chat-query-rewrite.service.ts](file:///D:/Developer/knowledge-hub/knowledge-hub-backend/src/ai/chat-query-rewrite.service.ts) | 意图路由、切题评估(`gradeHits`)、检索改写与回调隔离 |
| | [agentic-retrieve.ts](file:///D:/Developer/knowledge-hub/knowledge-hub-backend/src/ai/agentic-retrieve.ts) | 检索+评估封装（流式与非流式共用核心） |
| | [ai-stream.service.ts](file:///D:/Developer/knowledge-hub/knowledge-hub-backend/src/ai/ai-stream.service.ts) | Agentic RAG 流式主控（工具定义、中间件、SSE 协议、落库） |
| | [chat-short-memory.service.ts](file:///D:/Developer/knowledge-hub/knowledge-hub-backend/src/ai/chat-short-memory.service.ts) / [chat-long-memory.service.ts](file:///D:/Developer/knowledge-hub/knowledge-hub-backend/src/ai/chat-long-memory.service.ts) | Redis 短期热窗口 & Mem0 双层长期记忆 |
| **6. 观测与评测** | [langfuse.ts](file:///D:/Developer/knowledge-hub/knowledge-hub-backend/src/observability/langfuse.ts) / [run-experiment.ts](file:///D:/Developer/knowledge-hub/knowledge-hub-backend/src/ai/eval/run-experiment.ts) | `pnpm run eval:rag` 跑黄金数据集与自动评测指标 |
