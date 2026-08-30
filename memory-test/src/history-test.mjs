/**
 * history-test.mjs
 * 演示：使用 LangChain 的 InMemoryChatMessageHistory（内存消息历史）保存多轮对话，
 * 让模型能"记住"之前聊过的内容。
 */

// 加载 .env 环境变量（API Key、模型名等配置）
import 'dotenv/config';
// 引入 OpenAI Chat 模型（@langchain/openai），用于与模型对话
import { ChatOpenAI } from '@langchain/openai';
// 引入内存版聊天历史存储，对话保存在内存中
import { InMemoryChatMessageHistory } from "@langchain/core/chat_history";
// 引入消息类型：HumanMessage 用户消息、SystemMessage 系统提示
import { HumanMessage, SystemMessage } from "@langchain/core/messages";

// 初始化 Chat 模型：模型名、API Key、temperature 均取自环境变量
const model = new ChatOpenAI({
  modelName: process.env.OPENAI_MODEL_NAME, // 模型名称（如 gpt-4o）
  apiKey: process.env.OPENAI_API_KEY, // API 密钥
  temperature: 0, // 采样温度：0 时输出最稳定
  configuration: {
    baseURL: process.env.OPENAI_BASE_URL, // 自定义 API 地址（可指向代理或兼容服务）
  },
});

// 内存历史演示：把用户与助手的消息存进内存历史，实现多轮对话
async function inMemoryDemo() {
  // 创建内存消息历史对象（LangChain 的 ChatMessageHistory 接口）
  const history = new InMemoryChatMessageHistory();

  // 系统提示词：设定助手的角色和说话风格
  const systemMessage = new SystemMessage(
    "你是一个友好、幽默的做菜助手，喜欢分享美食和烹饪技巧。"
  );

  // 第一轮对话
  console.log("[第一轮对话]");
  // 构造用户消息
  const userMessage1 = new HumanMessage(
    "你今天吃的什么？"
  );
  // 把用户消息加入历史（history.addMessage）
  await history.addMessage(userMessage1);

  // 组装请求：系统提示 + 历史消息（getMessages 取出已存消息）
  const messages1 = [systemMessage, ...(await history.getMessages())];
  // 调用模型生成回复（model.invoke 传入消息数组）
  const response1 = await model.invoke(messages1);
  // 把助手回复也存入历史，供下一轮使用
  await history.addMessage(response1);

  console.log(`用户: ${userMessage1.content}`);
  console.log(`助手: ${response1.content}\n`);

  // 第二轮对话（基于历史记录）：历史里已有上一轮内容，模型据此理解"好吃吗"指什么
  console.log("[第二轮对话 - 基于历史记录]");
  const userMessage2 = new HumanMessage(
    "好吃吗？"
  );
  await history.addMessage(userMessage2);

  // 此时 getMessages 返回两轮共 4 条消息，模型能看到完整上下文
  const messages2 = [systemMessage, ...(await history.getMessages())];
  const response2 = await model.invoke(messages2);
  await history.addMessage(response2);

  console.log(`用户: ${userMessage2.content}`);
  console.log(`助手: ${response2.content}\n`);

  // 展示所有历史消息
  console.log("[历史消息记录]");
  // getMessages 返回全部历史消息数组
  const allMessages = await history.getMessages();
  console.log(`共保存了 ${allMessages.length} 条消息：`);
  allMessages.forEach((msg, index) => {
    // msg.type 区分角色：human 为用户，ai 为助手
    const type = msg.type;
    const prefix = type === 'human' ? '用户' : '助手';
    console.log(`  ${index + 1}. [${prefix}]: ${msg.content.substring(0, 50)}...`);
  });
}

// 执行演示；catch 捕获并打印运行中的错误
inMemoryDemo().catch(console.error);