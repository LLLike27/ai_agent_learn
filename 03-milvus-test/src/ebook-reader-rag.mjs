/**
 * =========================================
 * ebook-reader-rag.mjs —— 电子书 RAG 问答示例
 * =========================================
 * 本脚本演示完整的 RAG（Retrieval-Augmented Generation，检索增强生成）流程：
 *   1. 用户提出问题
 *   2. 把问题转成向量，在 Milvus 中检索最相关的电子书内容（召回）
 *   3. 把检索到的片段拼进 Prompt（上下文增强）
 *   4. 交给大模型生成回答（生成）
 * 前提：先运行 ebook-writer.mjs 把《天龙八部》内容写入 Milvus。
 */

// 加载 .env 环境变量（如 OPENAI_API_KEY 等）
import "dotenv/config";

// 导入 Milvus SDK：客户端与相似度度量枚举
import { MilvusClient, MetricType } from '@zilliz/milvus2-sdk-node';
// 导入 LangChain 的对话模型（生成回答）与 Embedding 模型（文本转向量）
import { ChatOpenAI, OpenAIEmbeddings } from "@langchain/openai";

/**
 * 集合名称（类似 MySQL 的表名）
 * 与 ebook-writer.mjs 写入时保持一致
 */
const COLLECTION_NAME = 'ebook_collection';

/**
 * 向量维度，与写入时的 Embedding 模型输出维度保持一致（1024 维）
 */
const VECTOR_DIM = 1024;

// 初始化 OpenAI Chat 模型（用于最终生成回答）
const model = new ChatOpenAI({
  temperature: 0.7,                        // 生成温度：越高回答越发散、越有创造性
  model: process.env.OPENAI_MODEL_NAME,    // 对话模型名称，如 gpt-4o
  apiKey: process.env.OPENAI_API_KEY,      // API Key
  configuration: {
    baseURL: process.env.OPENAI_BASE_URL,  // OpenAI 兼容接口地址
  },
});

// 初始化 Embeddings 模型（把文本转成向量，用于检索）
const embeddings = new OpenAIEmbeddings({
  apiKey: process.env.EMBEDDINGS_API_KEY,  // 与 writer 中 key 名称不同，需在 .env 中配置
  model: process.env.EMBEDDINGS_MODEL_NAME,
  configuration: {
    baseURL: process.env.EMBEDDINGS_BASE_URL // embedding 接口地址
  },
  dimensions: VECTOR_DIM
});

// 初始化 Milvus 客户端（gRPC 默认端口 19530）
const client = new MilvusClient({
  address: 'localhost:19530'
});

/**
 * 获取文本的向量嵌入
 * @param {string} text 待编码文本
 * @returns {Promise<number[]>} 文本向量
 */
async function getEmbedding(text) {
  const result = await embeddings.embedQuery(text);
  return result;
}

/**
 * 从 Milvus 中检索相关的电子书内容
 * @param {string} question 用户问题
 * @param {number} k 返回的最相似片段数（默认 3）
 * @returns {Promise<Array>} 检索到的片段数组（含 score 相似度）
 */
async function retrieveRelevantContent(question, k = 3) {
  try {
    // 生成问题的向量
    const queryVector = await getEmbedding(question);

    // 在 Milvus 中搜索相似的内容
    const searchResult = await client.search({
      collection_name: COLLECTION_NAME,   // 在哪个集合搜索
      vector: queryVector,                // 查询向量
      limit: k,                           // 取前 k 条最相似记录
      metric_type: MetricType.COSINE,     // 余弦相似度
      output_fields: ['id', 'book_id', 'chapter_num', 'index', 'content'] // 返回字段
    });
    return searchResult.results;
  } catch (error) {
    // 检索失败时打印错误并返回空数组，避免中断整个流程
    console.error('检索内容时出错:', error.message);
    return [];
  }
}

/**
 * 使用 RAG 回答关于《天龙八部》的问题
 * 流程：检索 -> 拼接上下文 -> 构造 Prompt -> 调用 LLM 生成回答
 * @param {string} question 用户问题
 * @param {number} k 检索召回条数（默认 3）
 * @returns {Promise<string>} 生成的回答文本
 */
async function answerEbookQuestion(question, k = 3) {
  try {
    console.log('='.repeat(80));
    console.log(`问题: ${question}`);
    console.log('='.repeat(80));

    // ---------- 1. 检索相关内容 ----------
    console.log('\n【检索相关内容】');
    const retrievedContent = await retrieveRelevantContent(question, k);

    // 没有召回结果时的兜底处理
    if (retrievedContent.length === 0) {
      console.log('未找到相关内容');
      return '抱歉，我没有找到相关的《天龙八部》内容。';
    }

    // ---------- 2. 打印检索到的内容及相似度 ----------
    // 展示召回片段的内容和与问题的相似度分数
    retrievedContent.forEach((item, i) => {
      console.log(`\n[片段 ${i + 1}] 相似度: ${item.score.toFixed(4)}`);
      console.log(`书籍: ${item.book_id}`);
      console.log(`章节: 第 ${item.chapter_num} 章`);
      console.log(`片段索引: ${item.index}`);
      console.log(`内容: ${item.content.substring(0, 200)}${item.content.length > 200 ? '...' : ''}`);
    });

    // ---------- 3. 构建上下文 ----------
    // 把多个片段格式化后用分隔符拼接成一段上下文文本
    const context = retrievedContent
      .map((item, i) => {
        return `[片段 ${i + 1}]
章节: 第 ${item.chapter_num} 章
内容: ${item.content}`;
      })
      .join('\n\n━━━━━\n\n');

    // ---------- 4. 构建 prompt ----------
    // 通过模板把"上下文"和"用户问题"组织成给大模型的提示词
    const prompt = `你是一个专业的《天龙八部》小说助手。基于小说内容回答问题，用准确、详细的语言。

请根据以下《天龙八部》小说片段内容回答问题：
${context}

用户问题: ${question}

回答要求：
1. 如果片段中有相关信息，请结合小说内容给出详细、准确的回答
2. 可以综合多个片段的内容，提供完整的答案
3. 如果片段中没有相关信息，请如实告知用户
4. 回答要准确，符合小说的情节和人物设定
5. 可以引用原文内容来支持你的回答

AI 助手的回答:`;

    // ---------- 5. 调用 LLM 生成回答 ----------
    console.log('\n【AI 回答】');
    // 把 Prompt 交给大模型，得到最终回答
    const response = await model.invoke(prompt);
    console.log(response.content);
    console.log('\n');

    return response.content;
  } catch (error) {
    // 任一环节出错时打印错误并返回兜底文案
    console.error('回答问题时出错:', error.message);
    return '抱歉，处理您的问题时出现了错误。';
  }
}

/**
 * 程序入口：连接 Milvus 并启动一次电子书 RAG 问答
 */
async function main() {
  try {
    console.log('连接到 Milvus...');
    // 等待底层连接建立完成
    await client.connectPromise;
    console.log('✓ 已连接\n');

    // 确保集合已加载到内存（只有加载后才能搜索）
    try {
      await client.loadCollection({ collection_name: COLLECTION_NAME });
      console.log('✓ 集合已加载\n');
    } catch (error) {
      // 如果已经加载，会报错，忽略即可
      if (!error.message.includes('already loaded')) {
        throw error;
      }
      console.log('✓ 集合已处于加载状态\n');
    }

    // 向 RAG 提出一个问题，召回 5 个片段作为上下文
    await answerEbookQuestion("鸠摩智会什么武功？", 5);
  } catch (error) {
    console.error('错误:', error.message);
  }
}

// 执行入口
main();
