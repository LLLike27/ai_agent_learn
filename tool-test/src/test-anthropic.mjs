import 'dotenv/config';
import { ChatAnthropic } from '@langchain/anthropic';

console.log('[🔧 Anthropic 配置测试]');
console.log(`API Key: ${process.env.ANTHROPIC_API_KEY ? '✅ 已配置' : '❌ 未配置'}`);
console.log(`Base URL: ${process.env.ANTHROPIC_BASE_URL ? '✅ 已配置' : '❌ 未配置'}`);
console.log(`Model: ${process.env.ANTHROPIC_MODEL || '❌ 未配置'}\n`);

const model = new ChatAnthropic({
  model: process.env.ANTHROPIC_MODEL || 'claude-haiku-4-5-20251001',
  apiKey: process.env.ANTHROPIC_API_KEY,
  temperature: 0,
  configuration: {
    baseURL: process.env.ANTHROPIC_BASE_URL,
  },
});

try {
  console.log('[⏳ 发送测试请求...]');
  const response = await model.invoke("你好，请简要自我介绍");
  console.log('[✅ 响应成功]\n');
  console.log(response.content);
} catch (error) {
  console.error('[❌ 错误]:', error.message);
}
