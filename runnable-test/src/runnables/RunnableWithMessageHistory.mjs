// ============================================
// LangChain：RunnableWithMessageHistory（对话历史管理）
//
// 演示内容：
// 1. 使用 ChatOpenAI 初始化大语言模型
// 2. 使用 ChatPromptTemplate 构建对话提示词
// 3. 使用 MessagesPlaceholder 注入历史消息
// 4. 使用 InMemoryChatMessageHistory 保存对话历史
// 5. 使用 RunnableWithMessageHistory 自动管理历史消息
// 6. 通过 sessionId 区分不同用户的对话上下文
//
// 核心原理：
// 每次调用模型前，将当前 session 对应的历史消息注入 Prompt；
// 模型生成回答后，再将本轮用户消息和 AI 回答保存到历史记录中。
// 注意：这不是模型自身拥有了记忆，而是每次请求时重新传入历史消息。
// ============================================


// 1. 加载环境变量
// 从项目根目录的 .env 文件中读取 API Key、模型名称、接口地址等配置
import 'dotenv/config';

// 2. 导入 LangChain 相关模块

// RunnableWithMessageHistory：
// 为 Runnable 链增加对话历史管理能力，自动读取和保存消息历史
import { RunnableWithMessageHistory } from "@langchain/core/runnables";

// InMemoryChatMessageHistory：
// 基于内存的聊天历史存储类，用于保存 HumanMessage 和 AIMessage
// 注意：数据只存在当前 Node.js 进程内，程序结束后历史记录会丢失
import { InMemoryChatMessageHistory } from "@langchain/core/chat_history";

// ChatOpenAI：
// 用于调用 OpenAI 兼容接口的大语言模型
import { ChatOpenAI } from "@langchain/openai";

// ChatPromptTemplate：
// 用于构建结构化的聊天提示词
//
// MessagesPlaceholder：
// 用于在 Prompt 中预留一个消息列表位置，后续可以动态注入历史对话
import {
  ChatPromptTemplate,
  MessagesPlaceholder,
} from "@langchain/core/prompts";

// StringOutputParser：
// 将模型返回的 AIMessage 对象解析为普通字符串，方便后续使用
import { StringOutputParser } from "@langchain/core/output_parsers";


// ============================================
// 3. 初始化大语言模型
// ============================================

const model = new ChatOpenAI({
  // 从环境变量读取模型名称
  modelName: process.env.OPENAI_MODEL_NAME,

  // API 密钥
  apiKey: process.env.OPENAI_API_KEY,

  // temperature 控制模型回答的随机性
  // 数值越低，回答通常越稳定；数值越高，回答通常越有创造性
  temperature: 0.3,

  // 自定义 OpenAI 兼容接口地址
  // 适用于通过第三方模型服务或代理接口调用模型
  configuration: {
    baseURL: process.env.OPENAI_BASE_URL,
  },
});


// ============================================
// 4. 构建聊天 Prompt
// ============================================

const prompt = ChatPromptTemplate.fromMessages([
  // System 消息：定义 AI 助手的角色和回答规则
  [
    "system",
    "你是一个简洁、有帮助的中文助手，会用 1-2 句话回答用户问题，重点给出明确、有用的信息。",
  ],

  // 历史消息占位符：
  // 每次调用时，RunnableWithMessageHistory 会根据 sessionId
  // 获取对应的历史消息，并将其填充到这里。
  //
  // 例如：
  // Human: 我的名字是神光，我来自山东。
  // AI: 很高兴认识你！
  //
  // 这些历史消息会在下一次请求模型时重新传入。
  new MessagesPlaceholder("history"),

  // 当前用户输入：
  // question 是动态变量，每次 invoke 时传入不同的问题
  ["human", "{question}"],
]);


// ============================================
// 5. 构建基础 Runnable 链
// ============================================

// 使用 pipe() 将多个 Runnable 串联起来：
//
// prompt -> model -> StringOutputParser
//
// 执行流程：
// 1. prompt：将输入数据转换为模型需要的消息格式
// 2. model：调用大语言模型生成回答
// 3. StringOutputParser：将 AIMessage 解析为普通字符串
//
// 注意：此时 simpleChain 本身不负责管理对话历史。
const simpleChain = prompt
  .pipe(model)
  .pipe(new StringOutputParser());


// ============================================
// 6. 创建消息历史存储容器
// ============================================

// 使用 Map 保存不同 Session 对应的聊天历史
//
// Key：sessionId（会话 ID）
// Value：InMemoryChatMessageHistory（该会话的消息历史）
//
// 数据结构示意：
//
// messageHistories = {
//   "user-123" => [
//     HumanMessage("我的名字是神光，我来自山东..."),
//     AIMessage("很高兴认识你！"),
//     HumanMessage("我刚才说我来自哪里？"),
//     AIMessage("你来自山东。")
//   ],
//
//   "user-456" => [
//     HumanMessage("你好"),
//     AIMessage("你好，有什么可以帮你？")
//   ]
// }
//
// 不同 sessionId 对应不同的历史记录，互不影响。
const messageHistories = new Map();


// 获取指定 Session 的聊天历史
const getMessageHistory = (sessionId) => {

  // 判断当前 sessionId 是否已经存在于 Map 中
  if (!messageHistories.has(sessionId)) {

    // 如果不存在，则创建一个新的聊天历史实例
    // 每个 sessionId 都有独立的消息历史容器
    messageHistories.set(
      sessionId,
      new InMemoryChatMessageHistory()
    );
  }

  // 返回当前 sessionId 对应的历史消息对象
  return messageHistories.get(sessionId);
};


// ============================================
// 7. 创建带消息历史管理能力的 Runnable
// ============================================

const chain = new RunnableWithMessageHistory({

  // 原始 Runnable 链
  // 负责 Prompt 处理、模型调用和输出解析
  runnable: simpleChain,

  // 历史记录获取函数
  // RunnableWithMessageHistory 会根据每次调用传入的 sessionId
  // 自动调用该函数，获取对应会话的历史记录
  getMessageHistory: (sessionId) => getMessageHistory(sessionId),

  // 指定从输入对象的哪个字段提取本轮用户消息
  //
  // 当前 invoke 输入结构：
  // {
  //   question: "我来自山东"
  // }
  //
  // 因此这里填写 question
  inputMessagesKey: "question",

  // 指定历史消息注入 Prompt 时使用的字段名称
  //
  // 必须与 MessagesPlaceholder("history") 中的名称一致
  // 这样历史消息才能正确注入 Prompt
  historyMessagesKey: "history",
});


// ============================================
// 8. 第一次对话：提供个人信息
// ============================================

console.log('--- 第一次对话（提供信息） ---');

// 调用 chain.invoke() 执行对话链
const result1 = await chain.invoke(

  // 本轮用户输入
  {
    question: "我的名字是神光，我来自山东，我喜欢编程、写作、金铲铲。",
  },

  // RunnableConfig 配置
  {
    configurable: {

      // 当前会话 ID
      //
      // RunnableWithMessageHistory 会通过这个 ID：
      // 1. 获取 user-123 对应的历史记录
      // 2. 将历史记录注入 Prompt
      // 3. 执行模型调用
      // 4. 将本轮用户消息和 AI 回答保存到历史记录
      //
      // 后续调用相同 sessionId，就能继续使用这段对话历史
      sessionId: "user-123",
    },
  }
);

console.log('问题: 我的名字是神光，我来自山东，我喜欢编程、写作、金铲铲。');
console.log('回答:', result1);
console.log();


// ============================================
// 9. 第二次对话：询问之前提供的信息
// ============================================

console.log('--- 第二次对话（询问之前的信息） ---');

const result2 = await chain.invoke(
  {
    question: "我刚才说我来自哪里？",
  },
  {
    configurable: {
      // 使用相同的 sessionId
      // 因此可以读取第一次对话保存的历史消息
      sessionId: "user-123",
    },
  }
);

console.log('问题: 我刚才说我来自哪里？');
console.log('回答:', result2);
console.log();


// ============================================
// 10. 第三次对话：继续询问之前的信息
// ============================================

console.log('--- 第三次对话（继续询问） ---');

const result3 = await chain.invoke(
  {
    question: "我的爱好是什么？",
  },
  {
    configurable: {
      // 继续使用 user-123
      // 历史记录中已经包含前两轮完整对话
      sessionId: "user-123",
    },
  }
);

console.log('问题: 我的爱好是什么？');
console.log('回答:', result3);
console.log();


// ============================================
// 11. 本示例总结
// ============================================
//
// 整体执行流程：
//
// 用户输入 question
//       |
//       v
// 根据 sessionId 获取历史记录
//       |
//       v
// 将历史消息注入 MessagesPlaceholder("history")
//       |
//       v
// ChatPromptTemplate 组合：
// System + History + 当前 Human 消息
//       |
//       v
// ChatOpenAI 调用模型
//       |
//       v
// StringOutputParser 解析模型输出
//       |
//       v
// 保存本轮 Human 消息 + AI 消息
//       |
//       v
// 返回模型回答
//
// 重点：
//
// 1. sessionId：决定使用哪一份对话历史。
// 2. messageHistories：负责管理不同会话的历史实例。
// 3. InMemoryChatMessageHistory：负责保存具体消息。
// 4. MessagesPlaceholder：负责给历史消息提供注入位置。
// 5. RunnableWithMessageHistory：负责协调历史读取、注入和保存。
//
// 注意：
// InMemoryChatMessageHistory 只适合学习和简单演示。
// 生产环境可以考虑 Redis、MySQL、MongoDB 等持久化存储，
// 同时需要考虑历史消息长度、上下文截断和摘要等问题。