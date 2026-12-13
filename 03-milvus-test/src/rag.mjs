/**
 * =========================================
 * rag.mjs —— 基于 Milvus 的完整 RAG 问答示例
 * =========================================
 * RAG（Retrieval-Augmented Generation，检索增强生成）流程：
 *   1. 用户提出问题
 *   2. 把问题转成向量，去 Milvus 中检索最相关的日记（召回）
 *   3. 把检索到的日记拼进 Prompt（上下文增强）
 *   4. 交给大模型生成有人情味的回答（生成）
 *
 * 相比单纯的 Milvus 搜索（query.mjs），这里多出了
 * "构造 Prompt + 调用 LLM 生成回答" 的环节。
 */

// 加载 .env 环境变量（如 OPENAI_API_KEY 等）
import "dotenv/config";

// 导入 Milvus SDK：客户端与相似度度量枚举
import { MilvusClient, MetricType } from '@zilliz/milvus2-sdk-node';
// 导入 LangChain 的对话模型与 Embedding 模型
import { ChatOpenAI, OpenAIEmbeddings } from "@langchain/openai";

/**
 * 集合名称（类似 MySQL 的表名）
 * 与 insert.mjs 创建时保持一致
 */
const COLLECTION_NAME = 'ai_diary';

/**
 * 向量维度，与 Embedding 模型输出维度保持一致（1024 维）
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
  apiKey: process.env.EMBEDDINGS_API_KEY,
  model: process.env.EMBEDDINGS_MODEL_NAME,
  configuration: {
    baseURL: process.env.EMBEDDINGS_BASE_URL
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
 * 从 Milvus 中检索相关的日记条目
 * @param {string} question 用户问题
 * @param {number} k 返回的最相似记录数（默认 2）
 * @returns {Promise<Array>} 检索到的日记数组（含 score 相似度）
 */
async function retrieveRelevantDiaries(question, k = 2) {
  try {
    // 生成问题的向量
    const queryVector = await getEmbedding(question);

    // 在 Milvus 中搜索相似的日记
    const searchResult = await client.search({
      collection_name: COLLECTION_NAME,   // 在哪个集合搜索
      vector: queryVector,                // 查询向量
      limit: k,                           // 取前 k 条最相似记录
      metric_type: MetricType.COSINE,     // 余弦相似度
      output_fields: ['id', 'content', 'date', 'mood', 'tags'] // 返回的字段
    });

    return searchResult.results;
  } catch (error) {
    // 检索失败时打印错误并返回空数组，避免中断整个流程
    console.error('检索日记时出错:', error.message);
    return [];
  }
}

/**
 * 使用 RAG 回答关于日记的问题
 * 流程：检索 -> 拼接上下文 -> 构造 Prompt -> 调用 LLM 生成回答
 * @param {string} question 用户问题
 * @param {number} k 检索召回条数（默认 2）
 * @returns {Promise<string>} 生成的回答文本
 */
async function answerDiaryQuestion(question, k = 2) {
  try {
    // 打印分隔线与问题
    console.log('='.repeat(80));
    console.log(`问题: ${question}`);
    console.log('='.repeat(80));

    // ---------- 1. 检索相关日记 ----------
    console.log('\n【检索相关日记】');
    const retrievedDiaries = await retrieveRelevantDiaries(question, k);

    // 没有召回结果时的兜底处理
    if (retrievedDiaries.length === 0) {
      console.log('未找到相关日记');
      return '抱歉，我没有找到相关的日记内容。';
    }

    // ---------- 2. 打印检索到的日记及相似度 ----------
    // 展示召回的日记内容，方便观察检索效果
    retrievedDiaries.forEach((diary, i) => {
      console.log(`\n[日记 ${i + 1}] 相似度: ${diary.score.toFixed(4)}`);
      console.log(`日期: ${diary.date}`);
      console.log(`心情: ${diary.mood}`);
      console.log(`标签: ${diary.tags?.join(', ')}`);
      console.log(`内容: ${diary.content}`);
    });

    // ---------- 3. 构建上下文 ----------
    // 把多条日记逐条格式化，再用 '━━━━━' 分隔拼接成一段上下文文本
    const context = retrievedDiaries
      .map((diary, i) => {
        return `[日记 ${i + 1}]
日期: ${diary.date}
心情: ${diary.mood}
标签: ${diary.tags?.join(', ')}
内容: ${diary.content}`;
      })
      .join('\n\n━━━━━\n\n');

    // ---------- 4. 构建 prompt ----------
    // 通过模板把"上下文"和"用户问题"组织成给大模型的提示词
    const prompt = `你是一个温暖贴心的 AI 日记助手。基于用户的日记内容回答问题，用亲切自然的语言。

请根据以下日记内容回答问题：
${context}

用户问题: ${question}

回答要求：
1. 如果日记中有相关信息，请结合日记内容给出详细、温暖的回答
2. 可以总结多篇日记的内容，找出共同点或趋势
3. 如果日记中没有相关信息，请温和地告知用户
4. 用第一人称"你"来称呼日记的作者
5. 回答要有同理心，让用户感到被理解和关心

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
 * 程序入口：连接 Milvus 并启动一次 RAG 问答
 */
async function main() {
  try {
    console.log('连接到 Milvus...');
    // 等待底层连接建立完成
    await client.connectPromise;
    console.log('✓ 已连接\n');

    // 向 RAG 提出一个问题，召回 2 条日记作为上下文
    await answerDiaryQuestion("我最近做了什么让我感到快乐的事情？", 2);
  } catch (error) {
    console.error('错误:', error.message);
  }
}

// 执行入口
main();