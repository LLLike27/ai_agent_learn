/**
 * truncation-memory.mjs —— 记忆策略：截断（Truncation）
 * 演示两种把"过长的历史对话"缩短的常见做法：
 *   1. 按消息条数截断：只保留最近的 N 条消息
 *   2. 按 token 数量截断：用 js-tiktoken 统计 token，配合 LangChain
 *      trimMessages 工具，只保留最近不超过 maxTokens 的消息
 */

// 引入内存消息历史（在当前进程内存中保存对话）
import { InMemoryChatMessageHistory } from "@langchain/core/chat_history";
// 引入消息类型 HumanMessage / AIMessage，以及官方截断工具 trimMessages
import { HumanMessage, AIMessage, trimMessages } from "@langchain/core/messages";
// 引入 js-tiktoken：OpenAI BPE 分词器，用于精确统计 token 数
import { getEncoding } from "js-tiktoken";

// ========== 1. 按消息数量截断 ==========
async function messageCountTruncation() {
  // 内存消息历史对象
  const history = new InMemoryChatMessageHistory();
  const maxMessages = 4; // 最多保留 4 条消息

  // 模拟 10 条简单对话（用户/助手交替）
  const messages = [
    { type: 'human', content: '我叫张三' },
    { type: 'ai', content: '你好张三，很高兴认识你！' },
    { type: 'human', content: '我今年25岁' },
    { type: 'ai', content: '25岁正是青春年华，有什么我可以帮助你的吗？' },
    { type: 'human', content: '我喜欢编程' },
    { type: 'ai', content: '编程很有趣！你主要用什么语言？' },
    { type: 'human', content: '我住在北京' },
    { type: 'ai', content: '北京是个很棒的城市！' },
    { type: 'human', content: '我的职业是软件工程师' },
    { type: 'ai', content: '软件工程师是个很有前景的职业！' },
  ];

  // 添加所有消息
  for (const msg of messages) {
    if (msg.type === 'human') {
      await history.addMessage(new HumanMessage(msg.content));
    } else {
      await history.addMessage(new AIMessage(msg.content));
    }
  }

// 取出历史中的全部消息
  let allMessages = await history.getMessages();

  // 按消息数量截断：用 slice 只保留最后 maxMessages 条（最近的对话）
  const trimmedMessages = allMessages.slice(-maxMessages);

  // 打印保留的结果：显示消息类型（Human/AI）和内容
  console.log(`保留消息数量: ${trimmedMessages.length}`);
  console.log("保留的消息:", trimmedMessages.map(m => `${m.constructor.name}: ${m.content}`).join('\n  '));
}


// 计算一组消息的总 token 数：逐条编码内容并累加长度
function countTokens(messages, encoder) {
  let total = 0;
  for (const msg of messages) {
    // 内容可能是字符串或结构化对象，统一转成字符串再编码
    const content = typeof msg.content === 'string' ? msg.content : JSON.stringify(msg.content);
    total += encoder.encode(content).length;
  }
  return total;
}

// ========== 2. 按 token 数量截断（使用 js-tiktoken 计数） ==========
async function tokenCountTruncation() {
  // 内存消息历史对象
  const history = new InMemoryChatMessageHistory();
  const maxTokens = 100; // 限制最多 100 个 token

  // 使用 cl100k_base 分词器（OpenAI 通用编码）
  const enc = getEncoding("cl100k_base");

  const messages = [
    { type: 'human', content: '我叫李四' },
    { type: 'ai', content: '你好李四，很高兴认识你！' },
    { type: 'human', content: '我是一名设计师' },
    { type: 'ai', content: '设计师是个很有创造力的职业！你主要做什么类型的设计？' },
    { type: 'human', content: '我喜欢艺术和音乐' },
    { type: 'ai', content: '艺术和音乐都是很好的爱好，它们能激发创作灵感。' },
    { type: 'human', content: '我擅长 UI/UX 设计' },
    { type: 'ai', content: 'UI/UX 设计非常重要，好的用户体验能让产品更成功！' },
  ];

  // 添加所有消息
  for (const msg of messages) {
    if (msg.type === 'human') {
      await history.addMessage(new HumanMessage(msg.content));
    } else {
      await history.addMessage(new AIMessage(msg.content));
    }
  }

  // 取回历史中的全部消息
  let allMessages = await history.getMessages();

  // 使用 LangChain 的 trimMessages 工具按 token 截断：
  //   - maxTokens: 允许的最大 token 数
  //   - tokenCounter: 提供自定义 token 计数函数（这里用 js-tiktoken）
  //   - strategy: "last" 表示从尾部开始保留（最新消息优先）
  const trimmedMessages = await trimMessages(allMessages, {
    maxTokens: maxTokens,
    tokenCounter: async (msgs) => countTokens(msgs, enc),
    strategy: "last", // 保留最近的消息
  });
  
  // 计算实际 token 数用于显示
  const totalTokens = countTokens(trimmedMessages, enc);
  
  console.log(`总 token 数: ${totalTokens}/${maxTokens}`);
  console.log(`保留消息数量: ${trimmedMessages.length}`);
  console.log("保留的消息:", trimmedMessages.map(m => {
    const content = typeof m.content === 'string' ? m.content : JSON.stringify(m.content);
    const tokens = enc.encode(content).length;
    return `${m.constructor.name} (${tokens} tokens): ${content}`;
  }).join('\n  '));
  
}

async function runAll() {
  // 依次执行两种截断方式
  await messageCountTruncation();
  await tokenCountTruncation();
}

// 程序入口
runAll().catch(console.error);
