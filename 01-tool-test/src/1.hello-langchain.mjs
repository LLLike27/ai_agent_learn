// ============================================
// LangChain 入门示例
// 演示 LangChain 最基础的用法：初始化一个 OpenAI 兼容的聊天模型并发送一句话
// ============================================

// 引入 dotenv，用于从 .env 文件加载环境变量（API Key 等配置）
import dotenv from 'dotenv';
// ChatOpenAI：LangChain 的 OpenAI 兼容聊天模型类（可对接通义千问等兼容服务）
import { ChatOpenAI } from '@langchain/openai';
// 调用 dotenv.config() 把 .env 中的配置加载到 process.env
dotenv.config();

// 创建聊天模型实例，参数全部来自环境变量
const model = new ChatOpenAI({
    modelName: process.env.OPENAI_MODEL_NAME, // 模型名称（如 qwen-coder-turbo）
    apiKey: process.env.OPENAI_API_KEY,       // API 密钥
    configuration: {
        baseURL: process.env.OPENAI_BASE_URL, // API 基础地址（OpenAI 格式的其他服务）
    },
});

// model.invoke() 调用：发送消息并等待模型回复（异步）
const response = await model.invoke("介绍下自己");
// response.content 即模型的文本回答，输出到控制台
console.log(response);
// AIMessage {
//   "id": "sBTmav--Lbax1e8PhY6dmAQ",
//   "content": "你好！我是 **Gemini**，是由 **Google** 训练的大型人工智能模型（当前版本为 Gemini 3.8 Flash）。\n\n作为一个多功能的人工智能助手，我被设计用来理解、生成自然语言，并协助你解决各种问题。以下是我能为你做的一些主要事情：\n\n1. **解答疑问与学习辅助**：无论是科学原理、历史事件、技术概念，还是日常生活中的常识，我都可以为你提供详细、易懂的解释。\n2. **写作与文本创作**：我可以帮你撰写或润色文章、邮件、报告、故事、诗歌，也能进行多语言之间的高质量翻译。\n3. **编程与技术支持**：我熟练掌握多种编程语言（如 Python、JavaScript、C++、Java 等），可以帮你编写代码、排查 Bug、解释算法或提供技术架构建议。\n4. **分析与归纳总结**：如果你有很长的文本、论文或复杂的需求，我可以帮你快速提取核心观点、制作摘要或进行逻辑拆解。\n5. **头脑风暴与创意策划**：从活动策划、产品命名到商业方案构思，我可以为你提供多样化的灵感和切入角度。\n\n作为 **Flash** 版本的模型，我的特点是**反应迅速、思维敏捷**，能够在极短的时间内为你提供高效且高质量的回答。\n\n今天有什么我可以帮你的吗？无论是工作、学习，还是随意的闲聊，随时告诉我！",
//   "additional_kwargs": {
//     "tool_calls": null,
//     "reasoning_content": null
//   },
//   "response_metadata": {
//     "tokenUsage": {
//       "promptTokens": 4,
//       "completionTokens": 823,
//       "totalTokens": 827
//     },
//     "finish_reason": "stop",
//     "model_provider": "openai",
//     "model_name": "gemini-3.8-flash-n"
//   },
//   "tool_calls": [],
//   "invalid_tool_calls": [],
//   "usage_metadata": {
//     "output_tokens": 823,
//     "input_tokens": 4,
//     "total_tokens": 827,
//     "input_token_details": {},
//     "output_token_details": {
//       "reasoning": 508
//     }
//   }
// }
console.log(response.content);