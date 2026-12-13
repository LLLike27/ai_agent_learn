/**
 * =========================================
 * ebook-query.mjs —— 电子书向量检索示例
 * =========================================
 * 本脚本演示 RAG 应用中的"检索"环节：
 *   1. 连接 Milvus 并加载电子书集合
 *   2. 把用户的问题文本转成向量（Embedding）
 *   3. 用余弦相似度在 ebook_collection 中检索最相似的电子书内容
 *   4. 打印命中的片段、相似度分数与章节信息
 * 前提：先运行 ebook-writer.mjs 完成电子书内容的写入。
 */

// 加载 .env 环境变量（如 OPENAI_API_KEY、EMBEDDINGS_MODEL_NAME 等）
import "dotenv/config";

// 导入 Milvus SDK：客户端，以及相似度度量枚举 MetricType
import { MilvusClient, MetricType } from '@zilliz/milvus2-sdk-node';
// 导入 LangChain 的 OpenAI Embedding 模型（把文本转成向量）
import { OpenAIEmbeddings } from "@langchain/openai";

/**
 * 集合名称（类似 MySQL 的表名）
 * 与 ebook-writer.mjs 写入时保持一致
 */
const COLLECTION_NAME = 'ebook_collection';

/**
 * 向量维度
 * 与写入时的 Embedding 模型输出维度保持一致（1024 维）
 */
const VECTOR_DIM = 1024;

/**
 * 初始化 Embedding（嵌入）模型
 * - apiKey:         OpenAI API Key
 * - model:          embedding 模型名称
 * - configuration:  OpenAI 兼容接口地址（支持第三方代理）
 * - dimensions:     输出向量维度
 */
const embeddings = new OpenAIEmbeddings({
  apiKey: process.env.EMBEDDINGS_API_KEY,
  model: process.env.EMBEDDINGS_MODEL_NAME,
  configuration: {
    baseURL: process.env.EMBEDDINGS_BASE_URL
  },
  dimensions: VECTOR_DIM
});

/**
 * 连接 Milvus 客户端（gRPC 默认端口 19530）
 */
const client = new MilvusClient({
  address: 'localhost:19530'
});

/**
 * 文本转向量
 * @param {string} text 待编码的文本
 * @returns {Promise<number[]>} 文本对应的向量数组
 */
async function getEmbedding(text) {
  const result = await embeddings.embedQuery(text);
  return result;
}

/**
 * 程序入口：加载集合并执行一次向量检索
 */
async function main() {
  try {
    console.log('Connecting to Milvus...');
    // 等待底层连接建立完成
    await client.connectPromise;
    console.log('✓ Connected\n');

    // 确保集合已加载到内存（只有加载后才能搜索）
    try {
      await client.loadCollection({ collection_name: COLLECTION_NAME });
      console.log('✓ 集合已加载\n');
    } catch (error) {
      // 如果已经加载，会报 already loaded 错误，忽略即可
      if (!error.message.includes('already loaded')) {
        throw error;
      }
      console.log('✓ 集合已处于加载状态\n');
    }

    // ============ 向量搜索 ============
    console.log('Searching for similar ebook content...');
    // 用户查询语句（针对《天龙八部》的提问）
    const query = '鸠摩智会什么武功？';
    console.log(`Query: "${query}"\n`);

    // 第一步：把问题文本转成查询向量
    const queryVector = await getEmbedding(query);
    // 第二步：在集合中做向量搜索
    // - vector:        查询向量
    // - limit:         最多返回 5 条最相似记录
    // - metric_type:   余弦相似度
    // - output_fields: 需要返回的字段（含 id、章节号、正文等）
    const searchResult = await client.search({
      collection_name: COLLECTION_NAME,
      vector: queryVector,
      limit: 5,
      metric_type: MetricType.COSINE,
      output_fields: ['id', 'book_id', 'chapter_num', 'index', 'content']
    });

    // 第三步：打印搜索结果（按相似度分数从高到低）
    console.log(`Found ${searchResult.results.length} results:\n`);
    searchResult.results.forEach((item, index) => {
      console.log(`${index + 1}. [Score: ${item.score.toFixed(4)}]`);
      console.log(`   ID: ${item.id}`);
      console.log(`   Book ID: ${item.book_id}`);
      console.log(`   Chapter: 第 ${item.chapter_num} 章`);
      console.log(`   Index: ${item.index}`);
      console.log(`   Content: ${item.content}\n`);
    });

  } catch (error) {
    // 统一捕获并打印异常
    console.error('Error:', error.message);
  }
}

// 执行入口
main();
