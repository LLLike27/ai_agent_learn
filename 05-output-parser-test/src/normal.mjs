/**
 * 文件：normal.mjs
 * 演示：最基础的"普通文本输出"调用方式。
 * 思路：直接在提示词里要求模型"以 JSON 格式返回"，得到文本后自己用 JSON.parse() 手动解析，
 *       不借助任何输出解析器（与 json-output-parser.mjs 形成对照）。
 */
import 'dotenv/config'; // 加载 .env 中的环境变量（API Key、模型名、接口地址）
import { ChatOpenAI } from '@langchain/openai'; // LangChain 封装的大模型客户端（OpenAI 兼容接口）

// 初始化模型
const model = new ChatOpenAI({
    modelName: process.env.OPENAI_MODEL_NAME, // 模型名称，从 .env 读取
    apiKey: process.env.OPENAI_API_KEY, // API 密钥，从 .env 读取
    temperature: 0, // 温度设为 0，输出更稳定
    configuration: {
        baseURL: process.env.OPENAI_BASE_URL, // 自定义接口地址（OpenAI 兼容网关/代理）
    },
});

// 简单的问题，要求 JSON 格式返回
const question = "请介绍一下爱因斯坦的信息。请以 JSON 格式返回，包含以下字段：name（姓名）、birth_year（出生年份）、nationality（国籍）、major_achievements（主要成就，数组）、famous_theory（著名理论）。";

try {
    console.log("🤔 正在调用大模型...\n");

    const response = await model.invoke(question); // 调用大模型，等待完整响应

    console.log("✅ 收到响应:\n");
    console.log(response.content); // 打印原始文本输出（期望是 JSON 字符串）

    // 解析 JSON：把模型返回的 JSON 文本手动转成 JS 对象（模型输出不规范时这里会抛错）
    const jsonResult = JSON.parse(response.content);
    console.log("\n📋 解析后的 JSON 对象:");
    console.log(jsonResult);

} catch (error) {
    console.error("❌ 错误:", error.message);
}

