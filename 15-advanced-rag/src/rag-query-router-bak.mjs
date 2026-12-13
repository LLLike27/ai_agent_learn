
import "dotenv/config";

import { ChatOpenAI, OpenAIEmbeddings } from "@langchain/openai";
import { Annotation, END, START, StateGraph } from "@langchain/langgraph";
import { Milvus } from "@langchain/community/vectorstores/milvus";

// ============================================================
// 1. 模型配置
// ============================================================

const llm = new ChatOpenAI({
  temperature: 0,
  model: process.env.OPENAI_MODEL_NAME,
  timeout: 60_000,
  maxRetries: 0,
  configuration: {
    baseURL: process.env.OPENAI_BASE_URL,
  },
  apiKey: process.env.OPENAI_API_KEY,
});

const embeddings = new OpenAIEmbeddings({
  model: process.env.EMBEDDINGS_MODEL_NAME,
  dimensions: 1024,
  configuration: {
    baseURL: process.env.EMBEDDINGS_BASE_URL,
  },
  apiKey: process.env.EMBEDDINGS_API_KEY,
});

// ============================================================
// 2. LangGraph 状态定义
// ============================================================

const GraphState = Annotation.Root({
  question: Annotation,
  k: Annotation,
  strategy: Annotation,
  routeReason: Annotation,
  documents: Annotation,
  generation: Annotation,
});

// Milvus 向量数据库实例
let vectorStore;

// ============================================================
// 3. 通用工具函数
// ============================================================

/**
 * 获取模型响应中的文本
 * 兼容 string 和 content block 数组
 */
function extractText(content) {
  if (typeof content === "string") {
    return content;
  }

  if (Array.isArray(content)) {
    return content
      .map((item) => {
        if (typeof item === "string") return item;
        if (item?.type === "text") return item.text ?? "";
        return "";
      })
      .join("");
  }

  return "";
}

/**
 * 格式化耗时
 */
function formatDuration(ms) {
  return `${(ms / 1000).toFixed(2)} 秒`;
}

/**
 * 流式生成 AI 回答
 */
async function streamLLM(prompt, label = "AI") {
  const startTime = Date.now();

  let firstTokenTime = null;
  let generation = "";
  let chunkCount = 0;

  console.log(`\n[${label}] 正在请求模型...`);
  console.log(`[${label}] Prompt 长度: ${prompt.length} 字符`);

  try {
    // 建立流式请求
    const stream = await llm.stream(prompt);

    console.log(`[${label}] ✓ 模型流已建立`);

    process.stdout.write("\n");

    // 接收模型流式响应
    for await (const chunk of stream) {
      const text = extractText(chunk.content);

      if (!text) continue;

      // 记录首 Token 时间
      if (firstTokenTime === null) {
        firstTokenTime = Date.now();

        console.log(
          `\n[${label}] 首 Token 耗时: ${formatDuration(
            firstTokenTime - startTime,
          )}`,
        );
      }

      chunkCount++;
      generation += text;

      process.stdout.write(text);
    }

    const totalTime = Date.now() - startTime;

    console.log("\n");
    console.log(`[${label}] ✓ 生成完成`);
    console.log(`[${label}] Token 块数量: ${chunkCount}`);
    console.log(`[${label}] 总耗时: ${formatDuration(totalTime)}`);

    if (firstTokenTime === null) {
      console.warn(`[${label}] ⚠ 模型没有返回任何文本内容`);
    }

    return generation;
  } catch (error) {
    console.error(`\n[${label}] ✗ 模型调用失败`);
    console.error("错误信息:", error.message);

    throw error;
  }
}

// ============================================================
// 4. Milvus 检索
// ============================================================

async function retrieveRelevantContent(question, k) {
  try {
    console.log("[MILVUS] 开始向量检索...");
    const startTime = Date.now();

    const docsWithScores =
      await vectorStore.similaritySearchWithScore(question, k);

    const documents = docsWithScores.map(([doc, score]) => ({
      score,
      content: doc.pageContent,
      id: doc.metadata?.id ?? "unknown",
      book_id: doc.metadata?.book_id ?? "未知",
      chapter_num: doc.metadata?.chapter_num ?? "未知",
      index: doc.metadata?.index ?? "未知",
    }));

    console.log(
      `[MILVUS] ✓ 检索完成，耗时 ${formatDuration(
        Date.now() - startTime,
      )}`,
    );

    return documents;
  } catch (error) {
    console.error("[MILVUS] ✗ 检索失败:", error.message);
    throw error;
  }
}

// ============================================================
// 5. ROUTE_QUESTION 节点：问题路由
// ============================================================

const routeQuestionNode = async (state) => {
  console.log("\n========== ROUTE_QUESTION ==========");

  const prompt = `
你是一个专业的问答路由器。

你的任务是判断用户问题是否需要检索外部知识库。

判断规则：

1. simple
适用于：
- 日常常识
- 简单定义
- 通用知识
- 不需要特定资料就能回答的问题

2. complex
适用于：
- 《天龙八部》的具体情节
- 小说人物关系
- 人物最终结局
- 具体章节内容
- 原文细节
- 需要事实证据支持的问题

输出规则：
只能输出 simple 或 complex。
不要输出其他文字，不要解释原因。

用户问题：
${state.question}

你的判断：
`;

  const startTime = Date.now();

  console.log("[ROUTER] 正在判断问题类型...");

  const response = await llm.invoke(prompt);

  const raw = extractText(response.content)
    .trim()
    .toLowerCase();

  // 严格识别模型输出
  const match = raw.match(/\b(simple|complex)\b/);

  // 无法识别时默认使用 RAG，避免小说问题直接回答
  const strategy =
    match?.[1] === "simple" ? "simple" : "complex";

  const reason = `模型原始输出：${raw || "空输出"}`;

  console.log(`[ROUTER] 模型输出: ${raw}`);
  console.log(`[ROUTER] 路由策略: ${strategy}`);
  console.log(
    `[ROUTER] 判断耗时: ${formatDuration(Date.now() - startTime)}`,
  );

  return {
    question: state.question,
    k: state.k,
    strategy,
    routeReason: reason,
  };
};

// ============================================================
// 6. RETRIEVE 节点：检索知识库
// ============================================================

const retrieveNode = async (state) => {
  console.log("\n========== RETRIEVE ==========");

  const documents = await retrieveRelevantContent(
    state.question,
    state.k,
  );

  if (documents.length === 0) {
    console.log("[RETRIEVE] ⚠ 没有检索到相关文档");
  } else {
    console.log(`[RETRIEVE] ✓ 命中 ${documents.length} 条文档`);

    documents.forEach((item, i) => {
      const preview =
        item.content.length > 120
          ? `${item.content.substring(0, 120)}...`
          : item.content;

      console.log(
        `\n[R${i + 1}] score=${Number(item.score).toFixed(4)}`,
      );

      console.log(
        `章节: 第 ${item.chapter_num} 章 | 索引: ${item.index}`,
      );

      console.log(`内容: ${preview}`);
    });
  }

  return {
    question: state.question,
    k: state.k,
    strategy: state.strategy,
    routeReason: state.routeReason,
    documents,
  };
};

// ============================================================
// 7. DIRECT_ANSWER 节点：直接回答
// ============================================================

const directAnswerNode = async (state) => {
  console.log("\n========== DIRECT_ANSWER ==========");

  const prompt = `
你是一个专业的中文 AI 助手。

请直接、准确、简洁地回答用户的问题。

如果不确定答案，请明确说明，不要编造事实。

用户问题：
${state.question}

请回答：
`;

  const generation = await streamLLM(
    prompt,
    "DIRECT_ANSWER",
  );

  return {
    question: state.question,
    k: state.k,
    strategy: state.strategy,
    routeReason: state.routeReason,
    documents: [],
    generation,
  };
};

// ============================================================
// 8. RAG_GENERATE 节点：结合检索内容生成答案
// ============================================================

const ragGenerateNode = async (state) => {
  console.log("\n========== RAG_GENERATE ==========");

  // 整理检索上下文
  const context = state.documents
    .map(
      (item, i) => `
[片段 ${i + 1}]
书籍：${item.book_id}
章节：第 ${item.chapter_num} 章
片段索引：${item.index}
相似度：${Number(item.score).toFixed(4)}
内容：
${item.content}
`,
    )
    .join("\n━━━━━━━━━━━━━━━━━━━━\n");

  console.log(`[RAG] 检索片段数量: ${state.documents.length}`);
  console.log(`[RAG] 上下文长度: ${context.length} 字符`);

  const prompt = `

你是一名严谨的小说知识库问答助手。

你的任务是根据提供的检索证据回答用户问题。

【最高优先级规则】

1. 只能使用提供的检索片段中的事实。
2. 禁止使用模型自身的预训练知识补充检索片段中没有的事实。
3. 禁止根据人物关系自行推测未出现的情节。
4. 每个关键结论必须有对应的检索片段作为依据。
5. 如果问题包含多个子问题，必须逐一检查是否有证据。
6. 如果某个问题没有检索到证据，明确标注「知识库暂无足够证据」。
7. 不允许为了让答案完整而编造缺失的信息。

【回答步骤】

第一步：分析用户问题，提取需要回答的关键事实。

第二步：逐一检查检索片段，找出支持每个事实的证据。

第三步：整合多个片段，消除重复信息，按照事件发展顺序组织答案。

第四步：检查所有结论是否有证据支持。

【输出格式】

## 问题分析
简要列出需要回答的关键问题。

## 检索证据
逐条列出相关证据，并标注章节和片段编号。

## 综合回答
根据证据整合出完整、连贯的答案。

## 信息缺口
说明哪些问题在当前检索结果中缺少证据。

【用户问题】
${state.question}

【检索内容】
${state.context}

请严格依据检索内容回答。

`;

  console.log("[RAG] 准备调用模型生成答案...");

  const generation = await streamLLM(
    prompt,
    "RAG_GENERATE",
  );

  return {
    question: state.question,
    k: state.k,
    strategy: state.strategy,
    routeReason: state.routeReason,
    documents: state.documents,
    generation,
  };
};

// ============================================================
// 9. 条件路由
// ============================================================

function decideNext(state) {
  console.log("\n========== CONDITIONAL ROUTING ==========");

  if (state.strategy === "simple") {
    console.log("[GRAPH] → DIRECT_ANSWER");
    return "direct_answer";
  }

  console.log("[GRAPH] → RETRIEVE");
  return "retrieve";
}

// ============================================================
// 10. 创建 LangGraph 工作流
// ============================================================

const graph = new StateGraph(GraphState)
  .addNode("route_question", routeQuestionNode)
  .addNode("direct_answer", directAnswerNode)
  .addNode("retrieve", retrieveNode)
  .addNode("rag_generate", ragGenerateNode)

  .addEdge(START, "route_question")

  .addConditionalEdges(
    "route_question",
    decideNext,
    {
      direct_answer: "direct_answer",
      retrieve: "retrieve",
    },
  )

  .addEdge("retrieve", "rag_generate")
  .addEdge("direct_answer", END)
  .addEdge("rag_generate", END)

  .compile();

// ============================================================
// 11. 初始化 Milvus
// ============================================================

async function initMilvus() {
  console.log("\n========== MILVUS INITIALIZATION ==========");

  console.log("[MILVUS] 正在连接 Milvus...");

  vectorStore = await Milvus.fromExistingCollection(
    embeddings,
    {
      collectionName: "ebook_collection",
      url: "localhost:19530",
      textField: "content",
      primaryField: "id",
      vectorField: "vector",

      indexCreateOptions: {
        metric_type: "COSINE",
        index_type: "HNSW",
        params: {
          M: 16,
          efConstruction: 200,
        },
        search_params: {
          ef: 64,
        },
      },
    },
  );

  vectorStore.indexSearchParams = {
    metric_type: "COSINE",
    params: JSON.stringify({
      ef: 64,
    }),
  };

  console.log("[MILVUS] ✓ 连接成功");

  try {
    await vectorStore.client.loadCollection({
      collection_name: "ebook_collection",
    });

    console.log("[MILVUS] ✓ 集合加载成功");
  } catch (error) {
    if (error.message?.includes("already loaded")) {
      console.log("[MILVUS] ✓ 集合已经处于加载状态");
    } else {
      throw error;
    }
  }
}

// ============================================================
// 12. 主程序
// ============================================================

async function main() {
  const question =
    "段誉会什么武功？";

  // const question =
  //   "雁门关事件的主谋，他的儿子最终结局是什么？";

  // const question = "西红柿炒鸡蛋怎么弄？";

  const k = 5;

  try {
    // 检查必要配置
    const requiredEnv = [
      "OPENAI_API_KEY",
      "OPENAI_BASE_URL",
      "OPENAI_MODEL_NAME",
      "EMBEDDINGS_API_KEY",
      "EMBEDDINGS_BASE_URL",
      "EMBEDDINGS_MODEL_NAME",
    ];

    const missingEnv = requiredEnv.filter(
      (key) => !process.env[key],
    );

    if (missingEnv.length > 0) {
      throw new Error(
        `缺少环境变量: ${missingEnv.join(", ")}`,
      );
    }

    // 输出 Mermaid 工作流
    const drawable = await graph.getGraphAsync();

    console.log("\n========== LANGGRAPH WORKFLOW ==========\n");

    console.log(
      drawable.drawMermaid({
        withStyles: true,
      }),
    );

    // 初始化 Milvus
    await initMilvus();

    console.log("\n" + "=".repeat(80));
    console.log(`问题: ${question}`);
    console.log("=".repeat(80));

    // 执行 LangGraph
    const result = await graph.invoke(
      {
        question,
        k,
        strategy: "",
        routeReason: "",
        documents: [],
        generation: "",
      },
      {
        recursionLimit: 10,
      },
    );

    // 输出检索结果
    if (result.strategy === "complex") {
      console.log("\n========== 检索相关内容 ==========");

      if (result.documents.length === 0) {
        console.log("未找到相关内容");
      } else {
        result.documents.forEach((item, i) => {
          console.log(
            `\n[片段 ${i + 1}] 相似度: ${item.score.toFixed(4)}`,
          );

          console.log(`书籍: ${item.book_id}`);
          console.log(`章节: 第 ${item.chapter_num} 章`);
          console.log(`片段索引: ${item.index}`);

          console.log(
            `内容: ${item.content.substring(0, 200)}${item.content.length > 200 ? "..." : ""
            }`,
          );
        });
      }
    }

    // 输出最终结果
    console.log("\n" + "=".repeat(80));
    console.log("最终执行结果");
    console.log("=".repeat(80));

    console.log(`问题: ${result.question}`);
    console.log(`路由策略: ${result.strategy}`);
    console.log(`路由原因: ${result.routeReason}`);

    if (result.generation?.trim()) {
      console.log("\n回答生成成功。");
    } else {
      console.log("\n⚠ 模型没有返回有效内容。");
    }

  } catch (error) {
    console.error("\n========== 程序执行失败 ==========");
    console.error("错误类型:", error.name);
    console.error("错误信息:", error.message);

    if (error.status) {
      console.error("HTTP 状态码:", error.status);
    }

    if (error.code) {
      console.error("错误代码:", error.code);
    }

    console.error("\n错误堆栈:");
    console.error(error.stack);

    process.exitCode = 1;
  }
}

// ============================================================
// 13. 启动程序
// ============================================================

main();
