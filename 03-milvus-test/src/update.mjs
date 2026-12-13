/**
 * =========================================
 * update.mjs —— Milvus 更新数据示例（upsert）
 * =========================================
 * 本脚本演示如何更新 Milvus 中的一条记录。
 * Milvus 本身没有独立 UPDATE 语句，
 * 官方推荐通过 upsert（更新或插入）实现：
 *   用相同的主键(id)重新写入数据，
 *   如果主键已存在则覆盖更新，不存在则新增插入。
 *
 * 注意：更新内容时，正文变了，它的向量也必须重新生成，
 * 否则向量与文本不匹配，检索结果会失真。
 */

// 加载 .env 环境变量（如 OPENAI_API_KEY 等）
import "dotenv/config";

// 导入 Milvus SDK 的客户端
import { MilvusClient } from '@zilliz/milvus2-sdk-node';

// 导入 LangChain 的 OpenAI Embedding 模型（用于重新计算向量）
import { OpenAIEmbeddings } from "@langchain/openai";

/**
 * 集合名称（与 insert.mjs 一致）
 */
const COLLECTION_NAME = 'ai_diary';

/**
 * 向量维度，与插入数据时保持一致（1024 维）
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
 * @param {string} text 待编码文本
 * @returns {Promise<number[]>} 文本向量
 */
async function getEmbedding(text) {
  const result = await embeddings.embedQuery(text);
  return result;
}

/**
 * 程序入口：更新指定 id 的日记内容
 */
async function main() {
  try {
    console.log('Connecting to Milvus...');
    // 等待底层连接建立完成
    await client.connectPromise;
    console.log('✓ Connected\n');

    // ============ 更新数据（Milvus 通过 upsert 实现更新） ============
    console.log('Updating diary entry...');
    // 要更新的记录主键
    const updateId = 'diary_001';

    // 组装更新后的完整数据
    // 注意：Milvus 的 upsert 要求提供完整的记录（除向量外的所有标量字段）
    const updatedContent = {
      id: updateId,                            // 主键与原来相同，才能覆盖原记录
      content: '今天下了一整天的雨，心情很糟糕。工作上遇到了很多困难，感觉压力很大。一个人在家，感觉特别孤独。',
      date: '2026-01-10',
      mood: 'sad',
      tags: ['生活', '散步', '朋友']
    };

    console.log('Generating new embedding...');
    // 内容变了，需要重新生成对应的向量
    const vector = await getEmbedding(updatedContent.content);
    // 把新向量合并进完整数据
    const updateData = { ...updatedContent, vector };

    // 调用 upsert：主键已存在则覆盖更新，否则插入新记录
    const result = await client.upsert({
      collection_name: COLLECTION_NAME,
      data: [updateData]
    });

    // 打印更新结果
    console.log(`✓ Updated diary entry: ${updateId}`);
    console.log(`  New content: ${updatedContent.content}`);
    console.log(`  New mood: ${updatedContent.mood}`);
    console.log(`  New tags: ${updatedContent.tags.join(', ')}\n`);

  } catch (error) {
    // 统一捕获并打印异常
    console.error('Error:', error.message);
  }
}

// 执行入口
main();