/**
 * retrieval-memory.mjs
 * 演示：策略3——检索（Retrieval）记忆。
 * 使用 Milvus 向量数据库存储历史对话，根据当前输入检索语义相关的历史，
 * 实现 RAG（Retrieval-Augmented Generation）流程：检索 -> 增强 -> 生成。
 */

// 加载 .env 环境变量
import 'dotenv/config';
// 引入 OpenAI Chat 模型和 Embeddings 模型
import { ChatOpenAI, OpenAIEmbeddings } from "@langchain/openai";
// 引入内存消息历史，用于存储当前会话的对话
import { InMemoryChatMessageHistory } from "@langchain/core/chat_history";
// 引入 Milvus 客户端与度量类型
import { MilvusClient, MetricType } from '@zilliz/milvus2-sdk-node';
// 引入消息类型
import { HumanMessage, SystemMessage } from "@langchain/core/messages";

// 集合名称，对应 Milvus 中的 conversations 表
const COLLECTION_NAME = 'conversations';
// 向量维度，需与集合定义一致
const VECTOR_DIM = 2048;

// 初始化 OpenAI Chat 模型，用于生成回答
const model = new ChatOpenAI({
  modelName: process.env.OPENAI_MODEL_NAME, // 模型名称
  apiKey: process.env.OPENAI_API_KEY, // API 密钥
  temperature: 0, // 输出确定性高
  configuration: {
    baseURL: process.env.OPENAI_BASE_URL, // 自定义 API 地址
  },
});

// 初始化 Embeddings 模型，用于将文本转为向量
const embeddings = new OpenAIEmbeddings({
  apiKey: process.env.EMBEDDINGS_API_KEY, // 向量模型 API 密钥
  model: process.env.EMBEDDINGS_MODEL_NAME, // 向量模型名称
  encodingFormat: 'float', // 向量编码格式
  configuration: {
    baseURL: process.env.EMBEDDINGS_BASE_URL // 自定义 API 地址
  },
  dimensions: VECTOR_DIM // 输出向量维度
});

// 初始化 Milvus 客户端，连接本机 19530 端口
const client = new MilvusClient({
  address: 'localhost:19530'
});

/**
 * 获取文本的向量嵌入
 * @param {string} text 输入文本
 * @returns {number[]} 文本对应的向量
 */
async function getEmbedding(text) {
  // embedQuery：把单条查询文本编码为向量
  const result = await embeddings.embedQuery(text);
  return result;
}

/**
 * 从 Milvus 中检索相关的历史对话
 * @param {string} query 用户的当前输入
 * @param {number} k 返回最相似的 k 条记录，默认 2
 * @returns {Array} 检索到的相似对话数组
 */
async function retrieveRelevantConversations(query, k = 2) {
  try {
    // 生成查询的向量
    const queryVector = await getEmbedding(query);

    // 在 Milvus 中搜索相似的对话（余弦相似度）
    const searchResult = await client.search({
      collection_name: COLLECTION_NAME, // 搜索的目标集合
      vector: queryVector, // 查询向量
      limit: k, // 返回前 k 条最相似的结果
      metric_type: MetricType.COSINE, // 使用余弦相似度度量
      output_fields: ['id', 'content', 'round', 'timestamp'] // 搜索结果返回的字段
    });

    // results 数组包含匹配的对话及其相似度分数（score 字段）
    return searchResult.results;
  } catch (error) {
    console.error('[Memory] 检索对话时出错:', error.message);
    return [];
  }
}

/**
 * 策略3: 检索（Retrieval）
 * 使用 Milvus 向量数据库存储历史对话，根据当前输入检索语义相关的历史
 * 实现 RAG（Retrieval-Augmented Generation）流程
 */

async function retrievalMemoryDemo() {
  try {
    console.log('[Memory] 连接到 Milvus...');
    await client.connectPromise;
    console.log('[Memory] ✓ 已连接\n');
  } catch (error) {
    console.error('[Memory] ❌ 无法连接到 Milvus:', error.message);
    console.log('[Memory] 请确保 Milvus 服务正在运行（localhost:19530）');
    return;
  }

  // 创建内存历史消息存储，用于保存当前会话的对话
  const history = new InMemoryChatMessageHistory();

  // 三组查询，用于测试 Milvus 检索效果
  const conversations = [
    { input: "我之前提到的机器学习项目进展如何？" }, // 期望检索到 conv_001（数据科学家）
    { input: "我周末经常做什么？" }, // 期望检索到 conv_003（打篮球看电影）
    { input: "我的职业是什么？" },  // 期望检索到 conv_005（软件工程师）
  ];

  for (let i = 0; i < conversations.length; i++) {
    const { input } = conversations[i];
    const userMessage = new HumanMessage(input);

    console.log(`[Memory] [第 ${i + 1} 轮对话]`);
    console.log(`[Memory] 用户: ${input}`);

    // 1. 检索相关的历史对话（从 Milvus 中按语义相似度搜索）
    console.log('[Memory] 【检索相关历史对话】');
    const retrievedConversations = await retrieveRelevantConversations(input, 2);

    let relevantHistory = "";
    if (retrievedConversations.length > 0) {
      // 显示检索到的相关历史及相似度分数
      retrievedConversations.forEach((conv, idx) => {
        console.log(`[Memory] [历史对话 ${idx + 1}] 相似度: ${conv.score.toFixed(4)}`);
        console.log(`[Memory] 轮次: ${conv.round}`);
        console.log(`[Memory] 内容: ${conv.content}`);
      });

      // 构建上下文：把检索到的历史对话拼接成字符串，作为 prompt 的一部分
      relevantHistory = retrievedConversations
        .map((conv, idx) => {
          return `[历史对话 ${idx + 1}]
轮次: ${conv.round}
${conv.content}`;
        })
        .join('\n\n━━━━━\n\n');
    } else {
      console.log('[Memory] 未找到相关历史对话');
    }

    // 2. 构建 prompt：如果有检索到的历史则作为上下文注入，否则直接用原始问题
    const contextMessages = relevantHistory
      ? [
        new HumanMessage(`相关历史对话：\n${relevantHistory}\n\n用户问题: ${input}`)
      ]
      : [userMessage];

    // 3. 调用模型生成回答——模型利用检索到的历史信息来回答
    console.log('[Memory] 【AI 回答】');
    const response = await model.invoke(contextMessages);

    // 保存当前对话到内存历史
    await history.addMessage(userMessage);
    await history.addMessage(response);

    // 4. 将本轮对话也保存到 Milvus 向量数据库，丰富后续检索的知识库
    const conversationText = `用户: ${input}\n助手: ${response.content}`;
    const convId = `conv_${Date.now()}_${i + 1}`;
    // 生成新对话的向量
    const convVector = await getEmbedding(conversationText);

    try {
      // 插入到 Milvus 集合中
      await client.insert({
        collection_name: COLLECTION_NAME,
        data: [{
          id: convId,
          vector: convVector,
          content: conversationText,
          round: i + 1,
          timestamp: new Date().toISOString()
        }]
      });
      console.log('[Memory] 💾 已保存到 Milvus 向量数据库');
    } catch (error) {
      console.warn('[Memory] 保存到向量数据库时出错:', error.message);
    }

    console.log(`[Memory] 助手: ${response.content}`);
  }
}

retrievalMemoryDemo().catch(console.error);
