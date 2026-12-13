# AI Agent 全栈学习指南与知识点总结（基于 Git 提交记录）

> 本文档依据本仓库自 `2026-06-28` 至 `2026-12-11` 的全部 Git 提交演进记录梳理而成，按**从单点能力 → 工程化后端 → 综合全栈实战**的学习顺序组织所有子项目与核心文件，并归纳核心技术知识点。

---

## 学习路线总览

```mermaid
flowchart LR
    S1[阶段1: LangChain基础与工具/MCP] --> S2[阶段2: RAG基础与Milvus向量库]
    S2 --> S3[阶段3: 对话记忆 / 输出解析 / Prompt / LCEL]
    S3 --> S4[阶段4: NestJS 工程化与流式/多模态/AG-UI]
    S4 --> S5[阶段5: LangGraph 与 Agentic RAG]
    S5 --> S6[阶段6: 高级检索 ES / GraphRAG / 观测评测]
    S6 --> S7[阶段7: DeepAgents 与基础设施组件]
    S7 --> S8[阶段8: Knowledge Hub 企业级全栈实战]
```

---

## 一、按 Git 提交顺序整理的学习路径与文件清单

### 阶段 1：LangChain 入门、Tool Calling 与 MCP（`2026-06-28` ~ `2026-08-25`）

- **关联提交**：`4c5c783`、`6d25be2`、`3e769f6`、`1d536f3`、`a04a8f2`、`99d89bd`、`a8f5efc`、`b6af00d`
- **对应目录**：[01-tool-test](./01-tool-test)
- **学习顺序与文件清单**：
  1. **环境与仓库概览**：[README.md](./README.md)、[package.json](./package.json)、[01-tool-test/.env.example](./01-tool-test/.env.example)
  2. **大模型最小调用**：
     - [01-tool-test/src/1.hello-langchain.mjs](./01-tool-test/src/1.hello-langchain.mjs) — OpenAI 兼容模型基础调用
     - [01-tool-test/src/test-anthropic.mjs](./01-tool-test/src/test-anthropic.mjs) — Anthropic Claude 接口接入对比
  3. **自定义工具（Tools）与 Tool Calling 循环**：
     - [01-tool-test/src/2.tool-file-read.mjs](./01-tool-test/src/2.tool-file-read.mjs) & [01-tool-test/src/tool-file-read2.mjs](./01-tool-test/src/tool-file-read2.mjs) — 定义文件读取工具与模型工具调用闭环
     - [01-tool-test/src/2.write.mjs](./01-tool-test/src/2.write.mjs) — 文件写入工具实践
     - [01-tool-test/src/3.1node-exec.mjs](./01-tool-test/src/3.1node-exec.mjs) — 命令执行工具（`child_process`）
     - [01-tool-test/src/3.2all-tools.mjs](./01-tool-test/src/3.2all-tools.mjs) — 多工具集合封装（读/写/列目录/执行命令）
     - [01-tool-test/src/3.mini-cursor.mjs](./01-tool-test/src/3.mini-cursor.mjs) — 综合多工具实现一个简易版 AI Coding Agent（Mini Cursor），配合 [01-tool-test/react-todo-app](./01-tool-test/react-todo-app) 作为测试生成/修改目标项目
  4. **MCP（Model Context Protocol）协议实战**：
     - [01-tool-test/src/4.my-mcp-server.mjs](./01-tool-test/src/4.my-mcp-server.mjs) — 基于 `@modelcontextprotocol/sdk` 手写本地 MCP Server
     - [01-tool-test/src/5.langchain-mcp-test.mjs](./01-tool-test/src/5.langchain-mcp-test.mjs) & [01-tool-test/src/5.write.mjs](./01-tool-test/src/5.write.mjs) — 通过 `@langchain/mcp-adapters` 在 LangChain 中接入 MCP 工具
     - [01-tool-test/src/6.mcp-test.mjs](./01-tool-test/src/6.mcp-test.mjs) — 完整 MCP 客户端与 Agent 联调

---

### 阶段 2：RAG 基础、文本切分与 Milvus 向量库（`2026-08-25` ~ `2026-08-29`）

- **关联提交**：`99d89bd`、`5d6092d`、`875c957`、`dc5676d`、`2772d8b`、`a8f5efc`、`83548d5`
- **对应目录**：[02-rag-test](./02-rag-test) → [03-milvus-test](./03-milvus-test)
- **学习顺序与文件清单**：
  1. **RAG 最小闭环与优化**：
     - [02-rag-test/src/1.hello-rag.mjs](./02-rag-test/src/1.hello-rag.mjs) — 文档 Embedding + 内存向量检索 + 问答生成最小流程
     - [02-rag-test/src/1.hello-rag-优化.mjs](./02-rag-test/src/1.hello-rag-优化.mjs) — Prompt 约束与检索效果优化版本
  2. **Document Loader 与文本切分器（Splitter）家族**：
     - [02-rag-test/src/loader-and-splitter.mjs](./02-rag-test/src/loader-and-splitter.mjs) & [02-rag-test/src/loader-and-splitter2.mjs](./02-rag-test/src/loader-and-splitter2.mjs) — Cheerio 网页加载与切分
     - [02-rag-test/src/tiktoken-test.mjs](./02-rag-test/src/tiktoken-test.mjs) — `js-tiktoken` Token 计数原理
     - [02-rag-test/src/CharacterTextSplitter-test.mjs](./02-rag-test/src/CharacterTextSplitter-test.mjs) — 按固定字符切分
     - [02-rag-test/src/RecursiveCharacterTextSplitter-test.mjs](./02-rag-test/src/RecursiveCharacterTextSplitter-test.mjs) — 递归字符切分（最常用）
     - [02-rag-test/src/TokenTextSplitter-test.mjs](./02-rag-test/src/TokenTextSplitter-test.mjs) — 按 Token 数切分
     - [02-rag-test/src/recursive-splitter-code.mjs](./02-rag-test/src/recursive-splitter-code.mjs)、[02-rag-test/src/recursive-splitter-markdown.mjs](./02-rag-test/src/recursive-splitter-markdown.mjs)、[02-rag-test/src/recursive-splitter-latex.mjs](./02-rag-test/src/recursive-splitter-latex.mjs) — 针对代码、Markdown、LaTeX 的结构化切分
  3. **Milvus 向量数据库实战**：
     - [03-milvus-test/src/insert.mjs](./03-milvus-test/src/insert.mjs) & [03-milvus-test/src/insert_demo.mjs](./03-milvus-test/src/insert_demo.mjs) — 建表（Schema/Index）、向量化写入
     - [03-milvus-test/src/query.mjs](./03-milvus-test/src/query.mjs) — 向量相似度检索与标量过滤
     - [03-milvus-test/src/update.mjs](./03-milvus-test/src/update.mjs) & [03-milvus-test/src/delete.mjs](./03-milvus-test/src/delete.mjs) — 向量记录更新与删除
     - [03-milvus-test/src/rag.mjs](./03-milvus-test/src/rag.mjs) — 基于 Milvus 的完整 RAG 问答
     - [03-milvus-test/src/ebook-writer.mjs](./03-milvus-test/src/ebook-writer.mjs) → [03-milvus-test/src/ebook-query.mjs](./03-milvus-test/src/ebook-query.mjs) → [03-milvus-test/src/ebook-reader-rag.mjs](./03-milvus-test/src/ebook-reader-rag.mjs) — 解析 `天龙八部.epub` 电子书分块入库并做长文档问答

---

### 阶段 3：对话记忆、结构化输出、Prompt 编排与 Runnable（`2026-08-29` ~ `2026-11-07`）

- **关联提交**：`dc5676d`、`9bee1ba`、`2772d8b`、`a8f5efc`、`83548d5`、`f51f21f`、`53262cf`、`6520025`、`a5e08eb`、`d53b2ad`、`e1924ce`
- **对应目录**：[04-memory-test](./04-memory-test) → [05-output-parser-test](./05-output-parser-test) → [06-prompt-template-test](./06-prompt-template-test) → [07-runnable-test](./07-runnable-test)
- **学习顺序与文件清单**：
  1. **Memory 对话记忆基础**：
     - [04-memory-test/src/history-test.mjs](./04-memory-test/src/history-test.mjs) ~ [04-memory-test/src/history-test3.mjs](./04-memory-test/src/history-test3.mjs) — 消息历史维护与本地 [chat_history.json](./04-memory-test/chat_history.json) 持久化
     - [04-memory-test/src/memory/truncation-memory.mjs](./04-memory-test/src/memory/truncation-memory.mjs) — 滑动窗口/消息截断策略
     - [04-memory-test/src/memory/summarization-memory.mjs](./04-memory-test/src/memory/summarization-memory.mjs) & [summarization-memory2.mjs](./04-memory-test/src/memory/summarization-memory2.mjs) — 历史对话摘要压缩策略
     - [04-memory-test/src/memory/insert-conversations.mjs](./04-memory-test/src/memory/insert-conversations.mjs) & [retrieval-memory.mjs](./04-memory-test/src/memory/retrieval-memory.mjs) — 基于 Milvus 向量召回的历史记忆检索
  2. **Output Parser 结构化输出与流式解析**：
     - [05-output-parser-test/src/normal.mjs](./05-output-parser-test/src/normal.mjs) — 非结构化基线对比
     - [05-output-parser-test/src/json-output-parser.mjs](./05-output-parser-test/src/json-output-parser.mjs) — `JsonOutputParser`
     - [05-output-parser-test/src/structured-output-parser.mjs](./05-output-parser-test/src/structured-output-parser.mjs) & [structured-output-parser2.mjs](./05-output-parser-test/src/structured-output-parser2.mjs) — Zod Schema 结构化输出解析
     - [05-output-parser-test/src/structured-json-schema.mjs](./05-output-parser-test/src/structured-json-schema.mjs) & [with-structured-output.mjs](./05-output-parser-test/src/with-structured-output.mjs) — 原生 JSON Schema / `withStructuredOutput`
     - [05-output-parser-test/src/tool-calls-args.mjs](./05-output-parser-test/src/tool-calls-args.mjs) & [tool-calls-args2.mjs](./05-output-parser-test/src/tool-calls-args2.mjs) — 通过 Tool Calls 提取结构化参数
     - 流式输出解析：[stream-normal.mjs](./05-output-parser-test/src/stream/stream-normal.mjs) → [xml-output-parser.mjs](./05-output-parser-test/src/stream/xml-output-parser.mjs) → [stream-structured-partial.mjs](./05-output-parser-test/src/stream/stream-structured-partial.mjs) → [stream-with-structured-output.mjs](./05-output-parser-test/src/stream/stream-with-structured-output.mjs) → [stream-tool-calls-raw.mjs](./05-output-parser-test/src/stream/stream-tool-calls-raw.mjs) → [stream-tool-calls-parser.mjs](./05-output-parser-test/src/stream/stream-tool-calls-parser.mjs)
     - 综合练习（`src/test/`）：[create-table.mjs](./05-output-parser-test/src/test/create-table.mjs)、[smart-import.mjs](./05-output-parser-test/src/test/smart-import.mjs)、[all-tools.mjs](./05-output-parser-test/src/test/all-tools.mjs)、[mini-cursor.mjs](./05-output-parser-test/src/test/mini-cursor.mjs)
  3. **Prompt Template 提示词编排**：
     - [06-prompt-template-test/src/prompt-template1.mjs](./06-prompt-template-test/src/prompt-template1.mjs) & [partial.mjs](./06-prompt-template-test/src/partial.mjs) — 基础模板与变量部分填充（`partial`）
     - [chat-prompt-template.mjs](./06-prompt-template-test/src/chat-prompt-template.mjs) ~ [chat-prompt-template3.mjs](./06-prompt-template-test/src/chat-prompt-template3.mjs) — System/Human/AI 多角色聊天模板
     - [messages-placeholder.mjs](./06-prompt-template-test/src/messages-placeholder.mjs) — `MessagesPlaceholder` 动态插入历史消息
     - [fewshot-prompt-template.mjs](./06-prompt-template-test/src/fewshot-prompt-template.mjs) — Few-Shot 少样本提示
     - [weekly-report-examples-writer-milvus.mjs](./06-prompt-template-test/src/weekly-report-examples-writer-milvus.mjs) → [example-selector1.mjs](./06-prompt-template-test/src/example-selector1.mjs) & [example-selector2.mjs](./06-prompt-template-test/src/example-selector2.mjs) — 语义相似动态示例选择器（ExampleSelector）
     - [pipeline-prompt-template.mjs](./06-prompt-template-test/src/pipeline-prompt-template.mjs) ~ [pipeline-prompt-template3-改.mjs](./06-prompt-template-test/src/pipeline-prompt-template3-改.mjs) — 多段组合式 Pipeline Prompt
  4. **LCEL 与 Runnable 核心抽象**：
     - [07-runnable-test/src/before.mjs](./07-runnable-test/src/before.mjs) vs [runnable.mjs](./07-runnable-test/src/runnable.mjs) — 传统命令式写法与 `.pipe()` 声明式链式调用对比
     - 原子组件（`src/runnables/`）：[RunnableLambda.mjs](./07-runnable-test/src/runnables/RunnableLambda.mjs) → [RunnableMap.mjs](./07-runnable-test/src/runnables/RunnableMap.mjs) → [RunnablePick.mjs](./07-runnable-test/src/runnables/RunnablePick.mjs) → [RunnablePassthrough.mjs](./07-runnable-test/src/runnables/RunnablePassthrough.mjs)（含 `-改`） → [RunnableEach.mjs](./07-runnable-test/src/runnables/RunnableEach.mjs)（含 `-测`） → [RunnableBranch.mjs](./07-runnable-test/src/runnables/RunnableBranch.mjs) → [RouterRunnable.mjs](./07-runnable-test/src/runnables/RouterRunnable.mjs) → [RunnableWithMessageHistory.mjs](./07-runnable-test/src/runnables/RunnableWithMessageHistory.mjs)
     - 实战改造（`src/cases/`）：[ebook-reader-rag.mjs](./07-runnable-test/src/cases/ebook-reader-rag.mjs)、[mcp-test.mjs](./07-runnable-test/src/cases/mcp-test.mjs)

---

### 阶段 4：NestJS 后端化、定时任务 Agent、语音交互与 AG-UI（`2026-11-07` ~ `2026-11-10`）

- **关联提交**：`ca106cf`、`acb4f6d`、`3d3c2a1`、`cdbd13f`、`1faa7c2`、`88b5b92`、`2f3f087`、`745ccc1`
- **对应目录**：[08-hello-nest-langchain](./08-hello-nest-langchain) → [09-cron-job-tool](./09-cron-job-tool) → [10-tts-stt-test](./10-tts-stt-test) → [11-asr-and-tts-nest-service](./11-asr-and-tts-nest-service) → [12-agui-backend](./12-agui-backend) + [13-agui-frontend](./13-agui-frontend)
- **学习顺序与文件清单**：
  1. **NestJS + LangChain + SSE 入门**：
     - [08-hello-nest-langchain](./08-hello-nest-langchain) — `src/ai/ai.controller.ts`、`ai.service.ts` 集成 `@langchain/openai` 与 SSE 流式响应，搭配 [public/sse-test.html](./08-hello-nest-langchain/public/sse-test.html) 调试
  2. **定时任务 AI Agent**：
     - [09-cron-job-tool](./09-cron-job-tool) — 结合 `@nestjs/schedule`、`cron` 与 TypeORM，封装 `cron-job-tool`、`db-users-crud-tool`、`send-mail-tool`、`time-now-tool`、`web-search-tool`，实现通过自然语言对话创建/管理定时任务与发邮件的 Agent
  3. **语音识别（ASR）与流式语音合成（TTS）**：
     - 先看纯脚本实验 [10-tts-stt-test](./10-tts-stt-test)：[tts-test.mjs](./10-tts-stt-test/src/tts-test.mjs) → [streaming-tts-test.mjs](./10-tts-stt-test/src/streaming-tts-test.mjs) → [asr-test.mjs](./10-tts-stt-test/src/asr-test.mjs) → [asr-tts-test.mjs](./10-tts-stt-test/src/asr-tts-test.mjs)
     - 再看 NestJS 双通道流式服务 [11-asr-and-tts-nest-service](./11-asr-and-tts-nest-service)：[speech.controller.ts](./11-asr-and-tts-nest-service/src/speech/speech.controller.ts)、[tts-relay.service.ts](./11-asr-and-tts-nest-service/src/speech/tts-relay.service.ts)（WebSocket 中继流式 TTS）、[ai.service.ts](./11-asr-and-tts-nest-service/src/ai/ai.service.ts)（滑动窗口记忆）及 [public/asr-ai-stream.html](./11-asr-and-tts-nest-service/public/asr-ai-stream.html)
  4. **AG-UI 前后端流式工具交互协议**：
     - [12-agui-backend](./12-agui-backend)（NestJS + Vercel AI SDK `ai` + `@ai-sdk/langchain`）
     - [13-agui-frontend](./13-agui-frontend)（React 19 + `@ai-sdk/react` + `streamdown` 代码/Mermaid 实时渲染 + [ToolPanels.tsx](./13-agui-frontend/src/components/ToolPanels.tsx) 工具调用过程面板）

---

### 阶段 5：LangGraph 状态机编排与 Agentic RAG（`2026-11-10` ~ `2026-11-11`）

- **关联提交**：`2c11bb3`、`b17e943`、`cbdd579`
- **对应目录**：[14-langgraph-test](./14-langgraph-test) → [15-advanced-rag](./15-advanced-rag)
- **学习顺序与文件清单**：
  1. **LangGraph 核心语法与编排模式**：
     - [14-langgraph-test/src/basic-graph.mjs](./14-langgraph-test/src/basic-graph.mjs) — State、Node、Edge 基础状态图
     - [conditional-routing.mjs](./14-langgraph-test/src/conditional-routing.mjs) — 条件边动态路由
     - [loop-retry.mjs](./14-langgraph-test/src/loop-retry.mjs) & [trigger-error.mjs](./14-langgraph-test/src/trigger-error.mjs) — 循环控制、自动重试与异常处理
     - [checkpointer-memory.mjs](./14-langgraph-test/src/checkpointer-memory.mjs) & [checkpointer-sqlite.mjs](./14-langgraph-test/src/checkpointer-sqlite.mjs) — 内存与 SQLite Checkpointer 状态持久化（断点续传 / `thread_id`）
     - [graph-interrupt.mjs](./14-langgraph-test/src/graph-interrupt.mjs) — Human-in-the-loop（`interrupt` 人工审批中断与恢复）
     - [prebuilt-tool-node.mjs](./14-langgraph-test/src/prebuilt-tool-node.mjs) & [prebuilt-agent.mjs](./14-langgraph-test/src/prebuilt-agent.mjs) — 预置 `ToolNode` 与 ReAct Agent
     - [multi-agent-supervisor.mjs](./14-langgraph-test/src/multi-agent-supervisor.mjs) — `@langchain/langgraph-supervisor` 多智能体主管调度模式
  2. **Agentic RAG（进阶检索增强）**：
     - [15-advanced-rag/src/naive-rag.mjs](./15-advanced-rag/src/naive-rag.mjs) — 普通 RAG 基线
     - [rag-query-router.mjs](./15-advanced-rag/src/rag-query-router.mjs) — Query Router（按问题类型路由到不同知识库或直答）
     - [rag-multihop.mjs](./15-advanced-rag/src/rag-multihop.mjs) — Multi-Hop 多跳检索与信息补全循环
     - [rag-webfallback.mjs](./15-advanced-rag/src/rag-webfallback.mjs) — 内部知识库检索不足时自动降级/回退到联网搜索

---

### 阶段 6：工程部署、混合检索（ES）、知识图谱（Neo4j）与可观测评测（`2026-11-12` ~ `2026-11-17`）

- **关联提交**：`28f902a`、`fdb72a9`、`46f5b36`、`c6fe7d0`、`f34efc7`
- **对应目录**：[16-nest-dockerfile-test](./16-nest-dockerfile-test) → [17-es-test](./17-es-test) → [18-neo4j-graphrag](./18-neo4j-graphrag) → [19-langsmith-test](./19-langsmith-test)
- **学习顺序与文件清单**：
  1. **NestJS Docker 容器化编排**：
     - [16-nest-dockerfile-test](./16-nest-dockerfile-test) — `Dockerfile`、`docker-compose.dev.yml`、`docker-compose.prod.yml`（TypeORM + MySQL 开发/生产部署）
  2. **Elasticsearch 全文 + 向量混合检索 & Rerank**：
     - 文档笔记：[17-es-test/es-test.md](./17-es-test/es-test.md)、[es-test2.md](./17-es-test/es-test2.md)、[es-test3.md](./17-es-test/es-test3.md)、[docker-compose.yml](./17-es-test/docker-compose.yml)
     - 索引与基础操作：[create.mjs](./17-es-test/src/create.mjs) → [operate.mjs](./17-es-test/src/operate.mjs)
     - 混合检索演进：[seed-data.mjs](./17-es-test/src/rag/seed-data.mjs) → [query-augment.mjs](./17-es-test/src/rag/query-augment.mjs) → [hybrid-retrieval.mjs](./17-es-test/src/rag/hybrid-retrieval.mjs) → [hybrid-retrieval-RRF.mjs](./17-es-test/src/rag/hybrid-retrieval-RRF.mjs)（BM25 + kNN + 倒数排序融合）
     - 重排精排：[dashscope-rerank.mjs](./17-es-test/src/rerank/dashscope-rerank.mjs)、[test.mjs](./17-es-test/src/rerank/test.mjs)
  3. **Neo4j 图数据库与 GraphRAG**：
     - [18-neo4j-graphrag/docker-compose.yml](./18-neo4j-graphrag/docker-compose.yml)、[cypher.md](./18-neo4j-graphrag/cypher.md)、[cypher2.md](./18-neo4j-graphrag/cypher2.md)
     - [neo4j-test.mjs](./18-neo4j-graphrag/src/neo4j-test.mjs)（`neo4j-driver` 基础连接与 Cypher）→ [graphrag.mjs](./18-neo4j-graphrag/src/graphrag.mjs)（LangGraph + Neo4j 图谱问答）
  4. **LangSmith 追踪与自动化评测**：
     - [19-langsmith-test/src/milvus_insert.mjs](./19-langsmith-test/src/milvus_insert.mjs) → [rag_agent.mjs](./19-langsmith-test/src/rag_agent.mjs) → [cli.mjs](./19-langsmith-test/src/cli.mjs)
     - 离线评测流水线：[eval/build_dataset.mjs](./19-langsmith-test/src/eval/build_dataset.mjs) → [eval/evaluators.mjs](./19-langsmith-test/src/eval/evaluators.mjs)（`openevals`） → [eval/run_eval.mjs](./19-langsmith-test/src/eval/run_eval.mjs)

---

### 阶段 7：DeepAgents、长期记忆（Mem0）与多模基础设施（`2026-11-17` ~ `2026-11-20`）

- **关联提交**：`b3074aa`、`350f5f2`、`5920087`、`3347b90`、`16374e8`、`ff375e9`、`8f9675b`、`61959c1`、`94306ae`
- **对应目录**：[20-deepagents-test](./20-deepagents-test) → [21-deep-research-assistant](./21-deep-research-assistant) → 基础设施实验（[22-pgsql-test](./22-pgsql-test)、[23-typeorm-pg-crud](./23-typeorm-pg-crud)、[24-redis-test](./24-redis-test)、[25-mem0-test](./25-mem0-test)、[26-oss-test](./26-oss-test)、[27-rabbitmq-test](./27-rabbitmq-test)）→ [28-multi-modal-agent](./28-multi-modal-agent) & [29-ai-canvas](./29-ai-canvas) → [30-langfuse-test](./30-langfuse-test)
- **学习顺序与文件清单**：
  1. **DeepAgents 框架与中间件**：
     - [20-deepagents-test/src/middleware-test.mjs](./20-deepagents-test/src/middleware-test.mjs) & [middleware-test2.mjs](./20-deepagents-test/src/middleware-test2.mjs) — `createMiddleware` 生命周期钩子
     - [filesystem-agent.mjs](./20-deepagents-test/src/deepagents/filesystem-agent.mjs) — 文件系统工作区代理
     - [memory-agent.mjs](./20-deepagents-test/src/deepagents/memory-agent.mjs) — `AGENTS.md` / 文件记忆加载
     - [summarization-agent.mjs](./20-deepagents-test/src/deepagents/summarization-agent.mjs) — 上下文摘要压缩
     - [skills-agent.mjs](./20-deepagents-test/src/deepagents/skills-agent.mjs) — 技能目录（Skill）动态加载
     - [subagent-agent.mjs](./20-deepagents-test/src/deepagents/subagent-agent.mjs) — 子代理委派协作
  2. **深度研究助手综合小项目**：
     - [21-deep-research-assistant](./21-deep-research-assistant) — 集成 `skills/`（`web-research` / `report-writer`）、`@langchain/quickjs` 代码沙箱、Todo 中间件与报告产出流程（[src/agent.mjs](./21-deep-research-assistant/src/agent.mjs)、[src/cli.mjs](./21-deep-research-assistant/src/cli.mjs)）
  3. **多类数据与消息中间件专项练习（为阶段 8 铺垫）**：
     - **PostgreSQL + TypeORM**：[22-pgsql-test](./22-pgsql-test)（原生 `pg` 建表与对话/消息模型）→ [23-typeorm-pg-crud](./23-typeorm-pg-crud)（NestJS + TypeORM CRUD 与语义检索）
     - **Redis 与对话记忆**：[24-redis-test](./24-redis-test)（含 [Redis 核心数据类型学习手册.md](./24-redis-test/Redis%20核心数据类型学习手册.md)、[agent-with-redis-memory.mjs](./24-redis-test/src/agent-with-redis-memory.mjs)）
     - **Mem0 长期记忆**：[25-mem0-test](./25-mem0-test)（[mem0-test.mjs](./25-mem0-test/src/mem0-test.mjs)、[mem0-scoped-memory-test.mjs](./25-mem0-test/src/mem0-scoped-memory-test.mjs) 作用域隔离、[mem0-local-api-demo.mjs](./25-mem0-test/src/mem0-local-api-demo.mjs)、[mem0-redis-mem0-agent.mjs](./25-mem0-test/src/mem0-redis-mem0-agent.mjs) 短期 Redis + 长期 Mem0 融合）
     - **对象存储**：[26-oss-test](./26-oss-test)（`minio-upload.mjs` / `oss-upload.mjs` / `s3-upload.mjs`）
     - **消息队列**：[27-rabbitmq-test](./27-rabbitmq-test)（`direct` / `fanout` / `topic` / `headers` 四种交换机模式）
  4. **多模态生成与 AI 画布**：
     - [28-multi-modal-agent](./28-multi-modal-agent) — DashScope 图像/音频/视频理解，以及 `wan/` 文生图、图生图、文生视频、图生视频
     - [29-ai-canvas](./29-ai-canvas) — NestJS + DashScope 生图 + 阿里云 OSS 签名直传 + 前端画布
  5. **Langfuse OpenTelemetry 追踪与评测**：
     - [30-langfuse-test](./30-langfuse-test) — [instrumentation.mjs](./30-langfuse-test/src/instrumentation.mjs) → [agent.mjs](./30-langfuse-test/src/agent.mjs) → [index.mjs](./30-langfuse-test/src/index.mjs) → [evaluate.mjs](./30-langfuse-test/src/evaluate.mjs)

---

### 阶段 8：企业级 AI 知识库全栈项目 `knowledge-hub` 与 MinerU 解析（`2026-11-24` ~ `2026-12-11`）

- **关联提交**：`b706ccf` → `53a6fe5` → `07d43e4` → `eb37da1` → `5d841a4` → `acde392` → `374d231` → `6147204` → `e7fa259` → `78a1f74` → `c7fe0e7` → `c3c5113` → `05b35c4` → `6c0ff79` → `a74c5c1` → `1462463` → `3c6c44c`（[31-mineru-test](./31-mineru-test)）→ `fe9ae4a` → `73e3ae4`
- **对应目录**：[31-mineru-test](./31-mineru-test)、[32-knowledge-hub-backend](./32-knowledge-hub-backend)、[33-knowledge-hub-frontend-react](./33-knowledge-hub-frontend-react)、[34-knowledge-hub-frontend-vue](./34-knowledge-hub-frontend-vue)

#### 1. 建议按 Git 版本演进理解后端（v1 ~ 完整版）：
| 演进版本 | Git Commit | 新增核心能力 | 重点阅读路径 |
| --- | --- | --- | --- |
| **v1 基础骨架** | `b706ccf` | PG 元数据 + Mongo 正文双写与雪花 ID | `src/main.ts`、`src/app.module.ts`、`src/document/document.service.ts` |
| **v2 多格式解析** | `53a6fe5` | PDF/DOCX/PPTX/XLSX 转 Markdown + RustFS 图床 | `src/document/parser/*`、`src/storage/rustfs.service.ts` |
| **v3 发布管线** | `eb37da1` | RabbitMQ 异步解耦 → RAG 向量分块 + ES 全文索引 | `src/mq/*`、`src/pipeline/chunking.service.ts`、`vector-index.service.ts`、`search-index.service.ts` |
| **v4 知识图谱** | `5d841a4` | LLM 结构化抽取实体关系 + Neo4j 建图 | `src/pipeline/extraction.service.ts`、`kg-extraction.schema.ts`、`graph-build.service.ts` |
| **v5 审核工作流** | `acde392` | 草稿/待审/已发布/归档状态机与免审开关 | `src/document/document-review.service.ts`、`document-status.ts` |
| **v6~v8 认证与 RBAC** | `6147204`、`e7fa259`、`78a1f74` | JWT 全局守卫、邮箱激活/重置（Redis+SMTP）、权限树 RBAC、团队管理 | `src/auth/*`、`src/user/*`、`src/team/*`、`src/redis/*` |
| **v9~v12 检索与图谱** | `c7fe0e7`、`05b35c4`、`6c0ff79` | ES 全文高亮、BM25+kNN→RRF→Rerank 混合检索、图谱统计过滤 | `src/search/*`、`src/graph/*`、`src/ai/hybrid-retrieval.service.ts`、`reranker.service.ts` |
| **v13~v14 会话与 SSE** | `a74c5c1`、`1462463` | 会话/消息落库、Bocha 联网搜索、Vercel AI SDK 流式问答 | `src/ai/chat-session.service.ts`、`web-search.service.ts`、`ai-stream.service.ts` |
| **完整版增强** | `73e3ae4` | 意图分类与指代改写、短期(Redis)+长期(Mem0)记忆、Agentic 检索与切题评估、Langfuse OTel、自动评测、分类/版本/评论点赞收藏/分享/站内通知 | `src/ai/chat-query-rewrite.service.ts`、`agentic-retrieve.ts`、`chat-short-memory.service.ts`、`chat-long-memory.service.ts`、`src/ai/eval/*`、`src/observability/langfuse.ts`、`src/notification/*` |

> 后端源码精读详细指南也可直接参考项目内置文档：[32-knowledge-hub-backend/PROJECT_FLOW.md](./32-knowledge-hub-backend/PROJECT_FLOW.md)、[agentic-rag.md](./32-knowledge-hub-backend/agentic-rag.md)、[chat-memory.md](./32-knowledge-hub-backend/chat-memory.md) 及各 `curl*.md`。

#### 2. 文档解析专项 & 双技术栈前端：
- **MinerU 专项**：[31-mineru-test](./31-mineru-test) — 对比 `agent-parse-*`（免 Token）与 `precise-parse-*`（v4 精准解析 + 批量轮询）
- **React 19 前端**：[33-knowledge-hub-frontend-react](./33-knowledge-hub-frontend-react)（Vite + Ant Design 6 + `@ai-sdk/react` + ECharts + KaTeX）
- **Vue 3 前端**：[34-knowledge-hub-frontend-vue](./34-knowledge-hub-frontend-vue)（Vite + Ant Design Vue + `@ai-sdk/vue` + unified/rehype 渲染）

---

## 二、项目核心知识点归纳

### 1. 大模型交互与 Agent 工具体系
- **Tool Calling 闭环**：使用 `zod` 定义工具参数 Schema，驱动模型在 `AIMessage(tool_calls) → Tool Execution → ToolMessage` 之间循环直到给出最终答案（`01-tool-test`）。
- **MCP 协议**：理解 MCP Server（stdio / HTTP）暴露标准 Tool 的方式，以及通过 `@langchain/mcp-adapters` 将外部工具无缝接入 LangChain Agent。
- **结构化输出**：对比 Prompt 约束 JSON、`JsonOutputParser`、`StructuredOutputParser`、模型原生 `withStructuredOutput` 以及基于 `tool_calls` 的流式局部参数解析（`05-output-parser-test`）。

### 2. Prompt 工程与 LCEL / Runnable 编排
- **Prompt 组合技巧**：`Partial` 预填充、`MessagesPlaceholder` 注入上下文、`FewShotPromptTemplate` + 向量语义 `ExampleSelector` 动态挑选少样本、`PipelinePromptTemplate` 组装复杂指令（`06-prompt-template-test`）。
- **LCEL 声明式管道**：掌握 `.pipe()` 与 `RunnableLambda`、`RunnableMap`、`RunnablePassthrough`、`RunnableBranch`、`RouterRunnable`、`RunnableWithMessageHistory`，统一支持 `invoke` / `stream` / `batch`（`07-runnable-test`）。

### 3. RAG（检索增强生成）全链路演进
- **文档解析与分块策略**：
  - Office/PDF 转 Markdown（`pdf-parse`、`mammoth`、`officeparser`、`exceljs`、MinerU API）及图片转存对象存储。
  - 按字符、Token（`tiktoken`）、递归字符及代码/Markdown 标题继承分块（`chunkSize` + `overlap`）。
- **多路召回与精排**：
  - **Vector RAG**：Embedding 向量化入库 Milvus 或 Elasticsearch `dense_vector`（kNN）。
  - **Hybrid Search + RRF + Rerank**：BM25 关键词检索 + 向量检索双路召回，使用 **RRF（Reciprocal Rank Fusion）** 合并排序，再调用 `qwen3-rerank` 模型做语义精排与阈值过滤（`17-es-test`、`32-knowledge-hub-backend`）。
- **GraphRAG**：使用 LLM 结构化抽取文档中的实体与关系写入 Neo4j，实现「文档-块-实体-关系」图谱构建与 Cypher 辅助检索（`18-neo4j-graphrag`、`32-knowledge-hub-backend`）。
- **Agentic RAG**：从单次检索升级为「意图分类 → 查询改写/指代消解 → 并行查库与图谱 → 切题评估（Grade）→ 不足重写再查 → 联网搜索兜底（Web Fallback）」（`15-advanced-rag`、`32-knowledge-hub-backend`）。

### 4. 对话记忆架构（短期 + 长期）
- **基础策略**：消息列表截断（滑动窗口）、历史对话 LLM 摘要压缩、基于向量库的对话检索（`04-memory-test`）。
- **生产双层记忆**：
  - **短期热窗口（Redis）**：只缓存近期纯净 `HumanMessage`/`AIMessage` 轮次（miss 时从 PostgreSQL 回填），避免检索原文污染上下文。
  - **长期记忆（Mem0）**：区分 `user` 级跨会话画像/偏好与 `session` 级任务约束，回答结束后异步分类写入并防止制度条文污染用户画像（`25-mem0-test`、`32-knowledge-hub-backend`）。

### 5. Agent 工作流编排框架
- **LangGraph**：有向有环状态图（State / Node / Conditional Edge / Loop）、`MemorySaver` 与 `SqliteSaver` Checkpointer 状态持久化、`interrupt` 人机协同审批、Multi-Agent Supervisor 主从架构（`14-langgraph-test`）。
- **DeepAgents**：`createMiddleware` 生命周期钩子（`beforeAgent` / `beforeModel` / `afterModel` / `afterAgent`）、Workspace 文件系统代理、Skill 技能目录加载、Subagent 委派与 `@langchain/quickjs` 沙箱执行（`20-deepagents-test`、`21-deep-research-assistant`）。

### 6. 流式协议、前后端协同与多模态
- **SSE 与 Vercel AI SDK（AG-UI）**：利用 `createUIMessageStream` + `@ai-sdk/react` / `@ai-sdk/vue` 传递思考过程（Reasoning）、自定义过程卡片（`data-intent` / `data-retrieve` / `data-graph` / `data-eval`）和 Markdown/Mermaid/KaTeX 实时渲染。
- **语音与多模态**：WebSocket 流式 TTS 中继、ASR+LLM+TTS 双通道语音对话、DashScope 多模态理解与文生图/生视频 + OSS 签名直传（`10-tts-stt-test`、`11-asr-and-tts-nest-service`、`28-multi-modal-agent`、`29-ai-canvas`）。

### 7. 可观测性与自动化评测（LLMOps）
- **全链路追踪**：LangSmith Trace 与 Langfuse + OpenTelemetry（`LangfuseSpanProcessor` + `CallbackHandler`），结合 `AsyncLocalStorage` 隔离内部评估/改写调用的回调，防止内部 JSON 泄漏到前端流。
- **离线评测体系**：构建 Golden Dataset 黄金数据集，使用 `openevals`（LangSmith）或 `dataset.runExperiment`（Langfuse）自动计算命中率、相关性、引用准确性等指标（`19-langsmith-test`、`30-langfuse-test`、`32-knowledge-hub-backend/src/ai/eval`）。

### 8. 企业级后端工程与多模存储设计
- **多数据库协同**：PostgreSQL（关系元数据、RBAC 权限、审核/版本/社交/会话）+ MongoDB（大文档正文）+ Redis（热会话/验证码 TTL）+ Elasticsearch（IK 分词全文 + 向量）+ Neo4j（知识图谱）+ RustFS/MinIO/OSS（文件与图片）。
- **异步解耦与安全**：RabbitMQ Topic Exchange 驱动发布后的 RAG / ES / KG 三路异步建索引；JWT + `@Roles` + `@RequirePermission` 全局守卫与跨 PG/ES/Neo4j 三端一致的文档 ACL 可见性过滤；Docker Compose 多服务编排。
