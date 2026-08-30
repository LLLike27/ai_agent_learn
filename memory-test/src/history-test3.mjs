/**
 * history-test3.mjs
 * 演示：从文件恢复之前保存的对话历史（持久化），
 * 在已有历史的基础上继续第三轮对话，展示 FileSystemChatMessageHistory 的持久化读取能力。
 */

// 加载 .env 环境变量
import 'dotenv/config';
// 引入 OpenAI Chat 模型
import { ChatOpenAI } from '@langchain/openai';
// 引入文件系统消息历史，用于从文件恢复历史消息
import { FileSystemChatMessageHistory } from "@langchain/community/stores/message/file_system";
// 引入消息类型：HumanMessage 用户消息、AIMessage 助手消息、SystemMessage 系统提示
import { HumanMessage, AIMessage, SystemMessage } from "@langchain/core/messages";
// 引入 Node 内置 path 模块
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

// 文件历史恢复演示：读取之前持久化的对话，继续对话
async function fileHistoryDemo() {
  // 指定存储文件的路径（与 history-test2 写入的是同一个文件）
  const filePath = path.join(process.cwd(), "chat_history.json");
  // 会话 ID 必须与保存时一致，才能读取到对应的历史
  const sessionId = "user_session_001";

  // 系统提示词
  const systemMessage = new SystemMessage(
    "你是一个友好、幽默的做菜助手，喜欢分享美食和烹饪技巧。"
  );

  // 创建文件系统消息历史（同样的 filePath + sessionId 会自动加载已有历史）
  const restoredHistory = new FileSystemChatMessageHistory({
    filePath: filePath,
    sessionId: sessionId,
  });

  // 从文件恢复历史消息（getMessages 会从 JSON 文件读取）
  const restoredMessages = await restoredHistory.getMessages();
  console.log(`从文件恢复了 ${restoredMessages.length} 条历史消息：`);
  restoredMessages.forEach((msg, index) => {
    // msg.type 区分角色：human 为用户，ai 为助手
    const type = msg.type;
    const prefix = type === 'human' ? '用户' : '助手';
    console.log(`  ${index + 1}. [${prefix}]: ${msg.content.substring(0, 50)}...`);
  });
  console.log();

  console.log("[第三轮对话]");
  const userMessage3 = new HumanMessage(
    "需要哪些食材？"
  );
  // 新消息追加到历史（也会写入文件持久化）
  await restoredHistory.addMessage(userMessage3);

  // 组装请求：系统提示 + 恢复的历史 + 新消息，模型能"记得"前两轮的内容
  const messages3 = [systemMessage, ...(await restoredHistory.getMessages())];
  const response3 = await model.invoke(messages3);
  await restoredHistory.addMessage(response3);

  console.log(`用户: ${userMessage3.content}`);
  console.log(`助手: ${response3.content}`);
  console.log(`✓ 对话已保存到文件\n`);
}

// 执行演示；catch 捕获并打印运行中的错误
fileHistoryDemo().catch(console.error);