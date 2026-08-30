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

// model.invoke()：发送消息并等待模型回复（异步）
const response = await model.invoke("介绍下自己");
// response.content 即模型的文本回答，输出到控制台
console.log(response.content);