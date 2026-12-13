/**
 * =========================================
 * query.mjs —— Milvus 向量搜索（ANN 检索）示例
 * =========================================
 * 本脚本演示 RAG 的"检索"环节：
 *   1. 连接 Milvus
 *   2. 把用户的问题文本转成向量
 *   3. 用余弦相似度在集合中搜索相近的日记
 *   4. 把命中的记录（id、内容、日期、心情、标签）打印出来
 */

// 加载 .env 环境变量（如 OPENAI_API_KEY 等）
import "dotenv/config";

// 导入 Milvus SDK：客户端，以及相似度度量枚举 MetricType
import { MilvusClient, MetricType } from '@zilliz/milvus2-sdk-node';
// 导入 LangChain 的 OpenAI Embedding 模型（把文本转成向量）
import { OpenAIEmbeddings } from "@langchain/openai";

/**
 * 集合名称（类似 MySQL 的表名）
 * 必须与 insert.mjs 创建时一致
 */
const COLLECTION_NAME = 'ai_diary';

/**
 * 向量维度
 * 与插入数据时使用的维度保持一致（1024 维）
 */
const VECTOR_DIM = 1024;

/**
 * 初始化 Embedding 模型
 * - apiKey:         OpenAI API Key
 * - model:          embedding 模型名称
 * - configuration:  OpenAI 兼容接口地址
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
 * @returns {Promise<number[]>} 文本的向量表示
 */
async function getEmbedding(text) {
  const result = await embeddings.embedQuery(text);
  return result;
}

/**
 * 程序入口：执行一次向量搜索
 */
async function main() {
  try {
    console.log('Connecting to Milvus...');
    // 等待底层连接建立完成
    await client.connectPromise;
    console.log('✓ Connected\n');

    // ============ 向量搜索 ============
    console.log('Searching for similar diary entries...');
    // 用户查询语句，可自行替换
    // const query = '我做饭或学习的日记';
    const query = '我想看看关于户外活动的笔记';
    console.log(`Query: "${query}"\n`);

    // 第一步：把问题文本转成向量
    const queryVector = await getEmbedding(query);

    // 第二步：在集合中做向量搜索
    const searchResult = await client.search({
      collection_name: COLLECTION_NAME,   // 在哪个集合搜索
      vector: queryVector,                // 查询向量
      limit: 2,                           // 最多返回 2 条最相似记录
      metric_type: MetricType.COSINE,     // 相似度度量方式：余弦相似度
      output_fields: ['id', 'content', 'date', 'mood', 'tags'] // 需要返回的字段
    });

    // 第三步：打印搜索结果
    console.log(`Found ${searchResult.results.length} results:\n`);
    // 遍历每条结果，按评分从高到低展示
    searchResult.results.forEach((item, index) => {
      console.log(`${index + 1}. [Score: ${item.score.toFixed(4)}]`);
      console.log(`   ID: ${item.id}`);
      console.log(`   Date: ${item.date}`);
      console.log(`   Mood: ${item.mood}`);
      console.log(`   Tags: ${item.tags?.join(', ')}`);
      console.log(`   Content: ${item.content}\n`);
    });

  } catch (error) {
    // 统一捕获并打印异常
    console.error('Error:', error.message);
  }
}

// 执行入口
main();