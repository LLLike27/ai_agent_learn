/**
 * history-test2.mjs
 * 演示：使用 LangChain 的 FileSystemChatMessageHistory（文件系统消息历史），
 * 把多轮对话保存到本地 JSON 文件，实现对话的持久化存储（程序重启后仍可恢复）。
 */

// 加载 .env 环境变量
import 'dotenv/config';
// 引入 OpenAI Chat 模型
import { ChatOpenAI } from '@langchain/openai';
// 引入文件系统消息历史，对话内容会写入磁盘上的 JSON 文件
import { FileSystemChatMessageHistory } from "@langchain/community/stores/message/file_system";
// 引入消息类型：HumanMessage 用户消息、SystemMessage 系统提示
import { HumanMessage, SystemMessage } from "@langchain/core/messages";
// 引入 Node 内置 path 模块，用于拼接文件路径
import path from "node:path";

// 初始化 Chat 模型：模型名、API Key、temperature 取自环境变量
const model = new ChatOpenAI({
  modelName: process.env.OPENAI_MODEL_NAME, // 模型名称
  apiKey: process.env.OPENAI_API_KEY, // API 密钥
  temperature: 0, // 输出确定性高
  configuration: {
    baseURL: process.env.OPENAI_BASE_URL, // 自定义 API 地址
  },
});

// 文件历史演示：把对话持久化保存到文件系统
async function fileHistoryDemo() {
  // 指定存储文件的路径（当前工作目录下的 chat_history.json）
  const filePath = path.join(process.cwd(), "chat_history.json");
  // 会话 ID：标识是哪一位用户的对话，可用于区分多个会话
  const sessionId = "user_session_001";

  // 系统提示词
  const systemMessage = new SystemMessage(
    "你是一个友好的做菜助手，喜欢分享美食和烹饪技巧。"
  );

  console.log("[第一轮对话]");
  // 创建文件系统消息历史：指定存储文件路径与会话 ID
  const history = new FileSystemChatMessageHistory({
    filePath: filePath,
    sessionId: sessionId,
  });

  const userMessage1 = new HumanMessage(
    "红烧肉怎么做"
  );
  // 用户消息写入历史（会同步写入 JSON 文件）
  await history.addMessage(userMessage1);

  // 组装请求：系统提示 + 从历史取出的消息
  const messages1 = [systemMessage, ...(await history.getMessages())];
  // 调用模型生成回复
  const response1 = await model.invoke(messages1);
  // 助手回复也写入历史文件
  await history.addMessage(response1);

  console.log(`用户: ${userMessage1.content}`);
  console.log(`助手: ${response1.content}`);
  console.log(`✓ 对话已保存到文件: ${filePath}\n`);

  console.log("[第二轮对话]");
  const userMessage2 = new HumanMessage(
    "好吃吗？"
  );
  // 新消息追加写入同一会话的历史文件
  await history.addMessage(userMessage2);

  // 读取历史时自动带上第一轮内容，模型能连贯理解对话
  const messages2 = [systemMessage, ...(await history.getMessages())];
  const response2 = await model.invoke(messages2);
  await history.addMessage(response2);

  console.log(`用户: ${userMessage2.content}`);
  console.log(`助手: ${response2.content}`);
  console.log(`✓ 对话已更新到文件\n`);
}

// 执行演示；catch 捕获并打印运行中的错误
fileHistoryDemo().catch(console.error);