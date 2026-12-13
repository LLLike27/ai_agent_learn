/**
 * summarization-memory.mjs —— 记忆策略：摘要总结（Summarization）
 * 演示：当对话消息过多时，让 LLM 把早期旧消息总结成一段摘要，
 * 只保留最近的消息，从而控制历史长度、节省 token，同时不丢失关键信息。
 * 这是 LangChain InMemoryChatMessageHistory + 总结策略的简化版实现。
 */

// 加载 .env 环境变量（OPENAI_API_KEY、OPENAI_BASE_URL、OPENAI_MODEL_NAME 等）
import 'dotenv/config';
// 引入 OpenAI 兼容的 Chat 模型（用于生成回答与摘要）
import { ChatOpenAI } from "@langchain/openai";
// 引入内存消息历史：在程序内存中保存多轮对话
import { InMemoryChatMessageHistory } from "@langchain/core/chat_history";
// 引入消息类型（Human 用户 / System 系统 / AI 助手）与 getBufferString（把消息数组拼成纯文本）
import { HumanMessage, SystemMessage, AIMessage, getBufferString } from "@langchain/core/messages";

// 初始化 Chat 模型：模型名 / Key / 温度（0 = 输出更确定）取自环境变量
const model = new ChatOpenAI({
  modelName: process.env.OPENAI_MODEL_NAME, // 对话模型名称
  apiKey: process.env.OPENAI_API_KEY,       // API 密钥
  temperature: 0,                           // 温度：越低回答越稳定
  configuration: {
    baseURL: process.env.OPENAI_BASE_URL,   // OpenAI 兼容接口地址（可指向代理）
  },
});

// ========== 总结策略演示 ==========
async function summarizationMemoryDemo() {
  // 内存消息历史：保存当前会话的所有消息
  const history = new InMemoryChatMessageHistory();
  const maxMessages = 6; // 超过 6 条消息时触发总结

  // 模拟一段关于"红烧肉"的多轮对话（人类消息 + 助手消息交替）
  const messages = [
    { type: 'human', content: '我想学做红烧肉，你能教我吗？' },
    { type: 'ai', content: '当然可以！红烧肉是一道经典的中式菜肴。首先需要准备五花肉、冰糖、生抽、老抽、料酒等材料。' },
    { type: 'human', content: '五花肉需要切多大块？' },
    { type: 'ai', content: '建议切成3-4厘米见方的块，这样既容易入味，口感也更好。切好后可以用开水焯一下去除血沫。' },
    { type: 'human', content: '炒糖色的时候有什么技巧吗？' },
    { type: 'ai', content: '炒糖色是关键步骤。用小火慢慢炒，等冰糖完全融化变成焦糖色，冒小泡时就可以下肉了。注意不要炒过头，否则会发苦。' },
    { type: 'human', content: '需要炖多长时间？' },
    { type: 'ai', content: '一般需要炖40-60分钟，用小火慢炖，直到肉变得软糯入味。可以用筷子戳一下，能轻松戳透就说明好了。' },
    { type: 'human', content: '最后收汁的时候要注意什么？' },
    { type: 'ai', content: '收汁时要用大火，不断翻动，让汤汁均匀包裹在肉块上。看到汤汁变得浓稠，颜色红亮就可以出锅了。' },
  ];

  // 添加所有消息
  for (const msg of messages) {
    if (msg.type === 'human') {
      await history.addMessage(new HumanMessage(msg.content));
    } else {
      await history.addMessage(new AIMessage(msg.content));
    }
  }

  // 取出历史中保存的全部消息
  let allMessages = await history.getMessages();

  console.log(`原始消息数量: ${allMessages.length}`);
  console.log("原始消息:", allMessages.map(m => `${m.constructor.name}: ${m.content}`).join('\n  '));

  // 如果消息过多，触发总结
  if (allMessages.length >= maxMessages) {
    const keepRecent = 2; // 保留最近 2 条消息

    // 分离要保留的消息和要总结的消息
    const recentMessages = allMessages.slice(-keepRecent);
    const messagesToSummarize = allMessages.slice(0, -keepRecent);

    console.log("\n💡 历史消息过多，开始总结...");
    console.log(`📝 将被总结的消息数量: ${messagesToSummarize.length}`);
    console.log(`📝 将被保留的消息数量: ${recentMessages.length}`);

    // 总结将被丢弃的旧消息
    const summary = await summarizeHistory(messagesToSummarize);

    // 清空历史消息，只保留最近的消息
    await history.clear();
    for (const msg of recentMessages) {
      await history.addMessage(msg);
    }

    console.log(`\n保留消息数量: ${recentMessages.length}`);
    console.log("保留的消息:", recentMessages.map(m => `${m.constructor.name}: ${m.content}`).join('\n  '));
    console.log(`\n总结内容（不包含保留的消息）: ${summary}`);
  } else {
    console.log("\n消息数量未超过阈值，无需总结");
  }
}

summarizationMemoryDemo().catch(console.error);

// 总结历史对话的函数：把一批旧消息交给 LLM 生成一段摘要
async function summarizeHistory(messages) {
  // 没有消息可总结时直接返回空串
  if (messages.length === 0) return "";

  // getBufferString 把消息数组转成"用户: ...\n助手: ..."的纯文本
  const conversationText = getBufferString(messages, {
    humanPrefix: "用户",
    aiPrefix: "助手",
  });

  const summaryPrompt = `请总结以下对话的核心内容，保留重要信息：

${conversationText}

总结：`;

  const summaryResponse = await model.invoke([new SystemMessage(summaryPrompt)]);
  return summaryResponse.content;
}
