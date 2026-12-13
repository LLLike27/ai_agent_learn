// ============================================
// Anthropic (Claude) SDK 配置测试示例
// 演示如何用 LangChain 的 ChatAnthropic 封装调用 Claude 模型
// 并检查环境变量是否正确配置
// ============================================

// 导入环境变量配置（.env）
import 'dotenv/config';
// ChatAnthropic：LangChain 的 Anthropic（Claude）模型封装
import { ChatAnthropic } from '@langchain/anthropic';

console.log('[🔧 Anthropic 配置测试]');
// 检查 .env 中的 Anthropic 配置是否齐全
console.log(`API Key: ${process.env.ANTHROPIC_API_KEY ? '✅ 已配置' : '❌ 未配置'}`);
console.log(`Base URL: ${process.env.ANTHROPIC_BASE_URL ? '✅ 已配置' : '❌ 未配置'}`);
console.log(`Model: ${process.env.ANTHROPIC_MODEL || '❌ 未配置'}\n`);

// 创建 Claude 模型实例，参数来自环境变量
const model = new ChatAnthropic({
  model: process.env.ANTHROPIC_MODEL || 'claude-haiku-4-5-20251001', // 模型名，未配置时使用默认值
  apiKey: process.env.ANTHROPIC_API_KEY,  // API 密钥
  temperature: 0,  // 温度：0 = 最确定
  configuration: {
    baseURL: process.env.ANTHROPIC_BASE_URL,  // API 基础地址（可指向代理或中转服务）
  },
});

try {
  console.log('[⏳ 发送测试请求...]');
  // model.invoke() 发送消息并等待 Claude 回复
  const response = await model.invoke("你好，请简要自我介绍");
  console.log('[✅ 响应成功]\n');
  console.log(response.content);  // 输出 Claude 的文本回答
} catch (error) {
  // 请求失败时打印错误（如 Key 无效、网络不通等）
  console.error('[❌ 错误]:', error.message);
}
