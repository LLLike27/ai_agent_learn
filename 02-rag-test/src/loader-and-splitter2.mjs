/**
 * 完整 RAG 流程演示（网页数据源）
 * 功能：抓取网页 → 切分文档 → 向量化存储 → 语义检索 → LLM 问答
 * 与 loader-and-splitter.mjs 相比，本文件补全了向量化、检索和问答环节
 */

// 加载 .env 环境变量（含 API Key、模型名称、Base URL 等配置）
import "dotenv/config";
// 引入 cheerio（网页 DOM 解析库，CheerioWebBaseLoader 的底层依赖）
import "cheerio";
// LangChain OpenAI 集成：ChatOpenAI（对话模型）与 OpenAIEmbeddings（文本向量化模型）
import { ChatOpenAI, OpenAIEmbeddings } from "@langchain/openai";
// 递归字符切分器：按一组分隔符递归地把长文本切成块
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
// 内存向量存储：在内存中构建向量索引，支持相似度检索
import { MemoryVectorStore } from "@langchain/classic/vectorstores/memory";
// 网页加载器：通过 Cheerio 从 URL 抓取并解析网页正文
import { CheerioWebBaseLoader } from "@langchain/community/document_loaders/web/cheerio";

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

// 创建网页加载器：抓取指定的掘金文章，只选取 class 为 .main-area p 的段落元素
const cheerioLoader = new CheerioWebBaseLoader(
  "https://juejin.cn/post/7233327509919547452",
  {
    selector: '.main-area p'
  }
);

// 执行加载，返回 Document 列表
const documents = await cheerioLoader.load();

// 断言加载结果只有 1 个文档（即 selector 选中的正文作为一个整体）
console.assert(documents.length === 1);
console.log(`Total characters: ${documents[0].pageContent.length}`);

// 创建递归字符切分器：按中文标点（句号、感叹号、问号）递归切分文本
const textSplitter = new RecursiveCharacterTextSplitter({
  chunkSize: 500,  // 每个分块的字符数
  chunkOverlap: 50,  // 分块之间的重叠字符数
  separators: ["。", "！", "？"],  // 分割符，优先使用段落分隔
});

// 执行切分：把网页文档切成多个小块，便于后续向量化
const splitDocuments = await textSplitter.splitDocuments(documents);

console.log(splitDocuments);


// 打印切分结果的分块数量
console.log(`文档分割完成，共 ${splitDocuments.length} 个分块\n`);

console.log("正在创建向量存储...");
// 将切分后的文档向量化并存入内存向量存储（此步骤会调用 embeddings 模型）
const vectorStore = await MemoryVectorStore.fromDocuments(
  splitDocuments,
  embeddings,
);
console.log("向量存储创建完成\n");

// 创建检索器：设置每次检索返回最相似的 2 个文档
const retriever = vectorStore.asRetriever({ k: 2 });

// 定义待回答的问题列表
const questions = [
  "父亲的去世对作者的人生态度产生了怎样的根本性逆转？"
];

// RAG 流程：对每个问题进行检索和回答
for (const question of questions) {
  console.log("=".repeat(80));
  console.log(`问题: ${question}`);
  console.log("=".repeat(80));

  // 使用 similaritySearchWithScore 获取文档和相似度评分（一次调用即可）
  const scoredResults = await vectorStore.similaritySearchWithScore(question, 2);

  // 从 scoredResults 中提取文档和评分
  const retrievedDocs = scoredResults.map(([doc]) => doc);
  console.log('retrievedDocs:', retrievedDocs);

  // 打印检索到的文档和相似度评分
  console.log("\n【检索到的文档及相似度评分】");
  scoredResults.forEach(([doc, score], i) => {
    // score 是向量距离（越小越相似），转换为相似度分数后保留 4 位小数
    const similarity = (1 - score).toFixed(4);

    console.log(`\n[文档 ${i + 1}] 相似度: ${similarity}`);
    console.log(`内容: ${doc.pageContent}`);
    if (doc.metadata && Object.keys(doc.metadata).length > 0) {
      console.log(`元数据:`, doc.metadata);
    }
  });

  // 构建 prompt：把检索到的文档拼接为上下文，连同问题一起发给 LLM
  const context = retrievedDocs
    .map((doc, i) => `[片段${i + 1}]\n${doc.pageContent}`)
    .join("\n\n━━━━━\n\n");

  const prompt = `你是一个文章辅助阅读助手，根据文章内容来解答：

文章内容：
${context}

问题: ${question}

你的回答:`;

  console.log("\n【AI 回答】");
  // 调用 LLM 根据上下文和问题生成最终回答
  const response = await model.invoke(prompt);
  console.log(response.content);
  console.log("\n");
}
