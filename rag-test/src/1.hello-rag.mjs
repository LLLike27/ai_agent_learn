/**
 * RAG（检索增强生成）基础流程演示
 * 功能：创建文档集合 → 向量化存储 → 语义检索 → LLM 生成回答
 * 展示了一个完整的 RAG 链路，使用"光光和东东"的友情故事作为示例数据
 */

// RAG（Retrieval-Augmented Generation）是一种结合检索和生成的技术，通常用于增强语言模型的回答能力。以下是一个完整的 RAG 流程演示，展示了如何创建文档集合、进行向量化存储、执行语义检索，并使用 LLM 生成回答。
// 检索增强生成 Retrieval Augmented Generation
import "dotenv/config";
// LangChain 的 OpenAI 集成：ChatOpenAI（对话模型）和 OpenAIEmbeddings（文本向量化模型）
import { ChatOpenAI, OpenAIEmbeddings } from "@langchain/openai";
// LangChain 文档模型：将文本内容及其元数据封装为 Document 对象
import { Document } from "@langchain/core/documents";
// 内存向量存储：在内存中构建向量索引，支持相似度检索
import { MemoryVectorStore } from "@langchain/classic/vectorstores/memory";

// 初始化 LLM 对话模型，用于根据检索结果生成最终回答
const model = new ChatOpenAI({
  temperature: 0,
  model: process.env.OPENAI_MODEL_NAME,
  apiKey: process.env.OPENAI_API_KEY,
  configuration: {
    baseURL: process.env.OPENAI_BASE_URL,
  },
});

// 初始化文本嵌入模型，用于将文本转换为向量（embedding）
const embeddings = new OpenAIEmbeddings({
  apiKey: process.env.EMBEDDINGS_API_KEY,
  model: process.env.EMBEDDINGS_MODEL_NAME,
  configuration: {
    baseURL: process.env.EMBEDDINGS_BASE_URL
  },
});

// 构建文档集合：每个 Document 包含故事正文和元数据（章节、角色、类型、心情）
const documents = [
  new Document({
    pageContent: `光光是一个活泼开朗的小男孩，他有一双明亮的大眼睛，总是带着灿烂的笑容。光光最喜欢的事情就是和朋友们一起玩耍，他特别擅长踢足球，每次在球场上奔跑时，就像一道阳光一样充满活力。`,
    metadata: {
      chapter: 1,
      character: "光光",
      type: "角色介绍",
      mood: "活泼"
    },
  }),
  new Document({
    pageContent: `东东是光光最好的朋友，他是一个安静而聪明的男孩。东东喜欢读书和画画，他的画总是充满了想象力。虽然性格不同，但东东和光光从幼儿园就认识了，他们一起度过了无数个快乐的时光。`,
    metadata: {
      chapter: 2,
      character: "东东",
      type: "角色介绍",
      mood: "温馨"
    },
  }),
  new Document({
    pageContent: `有一天，学校要举办一场足球比赛，光光非常兴奋，他邀请东东一起参加。但是东东从来没有踢过足球，他担心自己会拖累光光。光光看出了东东的担忧，他拍着东东的肩膀说："没关系，我们一起练习，我相信你一定能行的！"`,
    metadata: {
      chapter: 3,
      character: "光光和东东",
      type: "友情情节",
      mood: "鼓励",
    },
  }),
  new Document({
    pageContent: `接下来的日子里，光光每天放学后都会教东东踢足球。光光耐心地教东东如何控球、传球和射门，而东东虽然一开始总是踢不好，但他从不放弃。东东也用自己的方式回报光光，他画了一幅画送给光光，画上是两个小男孩在球场上一起踢球的场景。`,
    metadata: {
      chapter: 4,
      character: "光光和东东",
      type: "友情情节",
      mood: "互助",
    },
  }),
  new Document({
    pageContent: `比赛那天终于到了，光光和东东一起站在球场上。虽然东东的技术还不够熟练，但他非常努力，而且他用自己的观察力帮助光光找到了对手的弱点。在关键时刻，东东传出了一个漂亮的球，光光接球后射门得分！他们赢得了比赛，更重要的是，他们的友谊变得更加深厚了。`,
    metadata: {
      chapter: 5,
      character: "光光和东东",
      type: "高潮转折",
      mood: "激动",
    },
  }),
  new Document({
    pageContent: `从那以后，光光和东东成为了学校里最要好的朋友。光光教东东运动，东东教光光画画，他们互相学习，共同成长。每当有人问起他们的友谊，他们总是笑着说："真正的朋友就是互相帮助，一起变得更好的人！"`,
    metadata: {
      chapter: 6,
      character: "光光和东东",
      type: "结局",
      mood: "欢乐",
    },
  }),
  new Document({
    pageContent: `多年后，光光成为了一名职业足球运动员，而东东成为了一名优秀的插画师。虽然他们走上了不同的道路，但他们的友谊从未改变。东东为光光设计了球衣上的图案，光光在每场比赛后都会给东东打电话分享喜悦。他们证明了，真正的友情可以跨越时间和距离，永远闪闪发光。`,
    metadata: {
      chapter: 7,
      character: "光光和东东",
      type: "尾声",
      mood: "温馨",
    },
  }),
];

// 将文档集合向量化并存入内存向量存储（此步骤会调用 embeddings 模型）
const vectorStore = await MemoryVectorStore.fromDocuments(
  documents,
  embeddings,
);

// 创建检索器：设置每次检索返回最相似的 3 个文档
const retriever = vectorStore.asRetriever({ k: 3 });

// 定义待回答的问题列表
const questions = [
  "东东和光光是怎么成为朋友的？"
];

// RAG 流程：依次对每个问题进行检索和回答
for (const question of questions) {
  console.log("[RAG]", "=".repeat(80));
  console.log("[RAG]", `问题: ${question}`);
  console.log("[RAG]", "=".repeat(80));

  // 步骤 1：使用检索器查找与问题最相关的文档
  const retrievedDocs = await retriever.invoke(question);
  // 步骤 2：使用相似度搜索同时获取文档和评分（L2 距离，值越小越相似）
  const scoredResults = await vectorStore.similaritySearchWithScore(question, 3);
  console.log("[retrievedDocs]", "=".repeat(80));
  console.log(retrievedDocs);
  console.log("[scoredResults]", "=".repeat(80));
  console.log(scoredResults);
  // 打印每个检索到的文档及其相似度评分（将距离转换为相似度分数）
  console.log("[RAG]", "\n【检索到的文档及相似度评分】");
  retrievedDocs.forEach((doc, i) => {
    const scoredResult = scoredResults.find(([scoredDoc]) =>
      scoredDoc.pageContent === doc.pageContent
    );
    const score = scoredResult ? scoredResult[1] : null;
    const similarity = score !== null ? (1 - score).toFixed(4) : "N/A";

    console.log("[RAG]", `\n[文档 ${i + 1}] 相似度: ${similarity}`);
    console.log("[RAG]", `内容: ${doc.pageContent}`);
    console.log("[RAG]", `元数据: 章节=${doc.metadata.chapter}, 角色=${doc.metadata.character}, 类型=${doc.metadata.type}, 心情=${doc.metadata.mood}`);
  });

  // 步骤 3：将检索到的文档拼接为上下文文本
  const context = retrievedDocs
    .map((doc, i) => `[片段${i + 1}]\n${doc.pageContent}`)
    .join("\n\n━━━━━\n\n");

  // 步骤 4：构建 prompt，将上下文和问题一起发给 LLM
  const prompt = `你是一个讲友情故事的老师。基于以下故事片段回答问题，用温暖生动的语言。如果故事中没有提到，就说"这个故事里还没有提到这个细节"。

故事片段:
${context}

问题: ${question}

老师的回答:`;

  // 步骤 5：调用 LLM 生成最终回答
  console.log("[RAG]", "\n【AI 回答】");
  const response = await model.invoke(prompt);
  console.log("[RAG]", response.content);
  console.log("[RAG]", "\n");
}
