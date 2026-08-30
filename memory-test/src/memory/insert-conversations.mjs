/**
 * insert-conversations.mjs
 * 演示：把对话数据向量化（OpenAI Embeddings）后插入 Milvus 向量数据库。
 * 为后续的 RAG（检索增强生成）提供数据基础——Milvus 用于存储和检索对话向量。
 */

// 加载 .env 环境变量
import "dotenv/config";
// 引入 Milvus 客户端与数据类型/度量/索引枚举（@zilliz/milvus2-sdk-node）
import { MilvusClient, DataType, MetricType, IndexType } from '@zilliz/milvus2-sdk-node';
// 引入 OpenAI Embeddings 模型，用于把文本转为向量
import { OpenAIEmbeddings } from "@langchain/openai";

// 集合（Collection）名称，类似关系数据库中的表
const COLLECTION_NAME = 'conversations';
// 向量维度：与 Embeddings 模型输出的向量长度一致（2048 维）
const VECTOR_DIM = 2048;

// 初始化 Embeddings 模型：API Key、模型名、维度均取自环境变量
const embeddings = new OpenAIEmbeddings({
  apiKey: process.env.EMBEDDINGS_API_KEY, // 向量模型 API 密钥
  model: process.env.EMBEDDINGS_MODEL_NAME, // 向量模型名称
  configuration: {
    baseURL: process.env.EMBEDDINGS_BASE_URL // 自定义 API 地址
  },
  dimensions: VECTOR_DIM, // 输出的向量维度，必须与集合定义一致
  encodingFormat: 'float' // 向量编码格式为浮点数
});

// 初始化 Milvus 客户端：连接本机 19530 端口
const client = new MilvusClient({
  address: 'localhost:19530'
});

/**
 * 获取文本的向量嵌入
 * @param {string} text 输入文本
 * @returns {number[]} 该文本对应的向量
 */
async function getEmbedding(text) {
  // embedQuery：把单条查询文本编码为向量
  const result = await embeddings.embedQuery(text);
  return result;
}

async function main() {
  try {
    console.log('[Memory] 连接到 Milvus...');
    // connectPromise：等待与 Milvus 建立连接完成
    await client.connectPromise;
    console.log('[Memory] ✓ 已连接\n');

    // 创建集合：定义字段结构（主键 id、向量 vector、内容 content、轮次 round、时间戳 timestamp）
    console.log('[Memory] 创建集合...');
    await client.createCollection({
      collection_name: COLLECTION_NAME,
      fields: [
        // 主键字段：字符串类型，最大 50 字符
        { name: 'id', data_type: DataType.VarChar, max_length: 50, is_primary_key: true },
        // 向量字段：FloatVector 浮点向量，维度固定为 VECTOR_DIM
        { name: 'vector', data_type: DataType.FloatVector, dim: VECTOR_DIM },
        // 对话文本内容
        { name: 'content', data_type: DataType.VarChar, max_length: 5000 },
        // 对话轮次（第几轮）
        { name: 'round', data_type: DataType.Int64 },
        // 保存时间
        { name: 'timestamp', data_type: DataType.VarChar, max_length: 100 }
      ]
    });
    console.log('[Memory] ✓ 集合已创建');

    // 创建索引：对向量字段建立 IVF_FLAT 索引，用余弦相似度（COSINE）度量向量距离
    console.log('[Memory] 创建索引...');
    await client.createIndex({
      collection_name: COLLECTION_NAME,
      field_name: 'vector',
      index_type: IndexType.IVF_FLAT, // 索引类型：IVF_FLAT 聚簇倒排索引
      metric_type: MetricType.COSINE // 相似度度量：余弦相似度
    });
    console.log('[Memory] ✓ 索引已创建');

    // 加载集合到内存，之后才能进行搜索/插入
    console.log('[Memory] 加载集合...');
    await client.loadCollection({ collection_name: COLLECTION_NAME });
    console.log('[Memory] ✓ 集合已加载');

    // 插入对话数据：定义 5 条示例对话，每条包含 id、内容、轮次、时间
    console.log('[Memory] 插入对话数据...');
    const conversations = [
      {
        id: 'conv_001',
        content: '用户: 我叫赵六，是一名数据科学家\n助手: 很高兴认识你，赵六！数据科学是一个很有趣的领域。',
        round: 1,
        timestamp: new Date().toISOString()
      },
      {
        id: 'conv_002',
        content: '用户: 我最近在研究机器学习算法\n助手: 机器学习确实很有意思，你在研究哪些算法呢？',
        round: 2,
        timestamp: new Date().toISOString()
      },
      {
        id: 'conv_003',
        content: '用户: 我喜欢打篮球和看电影\n助手: 运动和文化娱乐都是很好的爱好！',
        round: 3,
        timestamp: new Date().toISOString()
      },
      {
        id: 'conv_004',
        content: '用户: 我周末经常去电影院\n助手: 看电影是很好的放松方式。',
        round: 4,
        timestamp: new Date().toISOString()
      },
      {
        id: 'conv_005',
        content: '用户: 我的职业是软件工程师\n助手: 软件工程师是个很有前景的职业！',
        round: 5,
        timestamp: new Date().toISOString()
      }
    ];

    console.log('[Memory] 生成向量嵌入...');
    // Promise.all 并行地为每条对话生成向量，得到带 vector 字段的完整数据
    const conversationData = await Promise.all(
      conversations.map(async (conv) => ({
        ...conv, // 保留原有字段
        vector: await getEmbedding(conv.content) // 为内容生成向量
      }))
    );

    // 批量插入：把带向量的对话数据写入 Milvus 集合
    const insertResult = await client.insert({
      collection_name: COLLECTION_NAME,
      data: conversationData
    });
    // insert_cnt 为实际插入的记录数
    console.log(`[Memory] ✓ 已插入 ${insertResult.insert_cnt} 条记录\n`);

    console.log('='.repeat(60));
    console.log('[Memory] 说明：已成功将对话数据插入到 Milvus 向量数据库');
    console.log('[Memory] 这些对话数据将用于后续的 RAG 检索');
    console.log('='.repeat(60) + '\n');

  } catch (error) {
    console.error('[Memory] 错误:', error);
  }
}

main();
