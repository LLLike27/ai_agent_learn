/**
 * 文件：json-output-parser.mjs
 * 演示：大模型输出解析 - 使用 LangChain 的 JsonOutputParser 处理 JSON 文本输出。
 * 思路：先在提示词里拼接 parser 生成的"请按 JSON 格式输出"说明，让模型输出 JSON 文本，
 *       再调用 parser.parse() 把文本自动解析成 JS 对象（解析器可容忍输出前后的杂质文字）。
 */
import 'dotenv/config'; // 加载项目根目录 .env 文件中的环境变量（API Key、模型名等）
import { ChatOpenAI } from '@langchain/openai'; // LangChain 封装的大模型客户端（此处为 OpenAI 兼容接口）
import { JsonOutputParser } from '@langchain/core/output_parsers'; // JSON 输出解析器：把模型返回的 JSON 文本解析成对象

// 初始化模型
const model = new ChatOpenAI({
    modelName: process.env.OPENAI_MODEL_NAME, // 模型名称，从 .env 读取
    apiKey: process.env.OPENAI_API_KEY, // API 密钥，从 .env 读取
    temperature: 0, // 温度设为 0，让输出更稳定、少发散
    configuration: {
        baseURL: process.env.OPENAI_BASE_URL, // 自定义接口地址（OpenAI 兼容网关/代理）
    },
});

// 创建 JsonOutputParser 解析器：负责把模型返回的 JSON 文本解析成 JS 对象
const parser = new JsonOutputParser();

// 组装提示词：问题本身 + parser 自动生成的"请按如下 JSON 结构输出"格式说明
const question = `请介绍一下爱因斯坦的信息。请以 JSON 格式返回，包含以下字段：name（姓名）、birth_year（出生年份）、nationality（国籍）、major_achievements（主要成就，数组）、famous_theory（著名理论）。

${parser.getFormatInstructions()}`; // getFormatInstructions()：生成引导模型输出 JSON 的格式要求
console.log('{parser.getFormatInstructions()}:', parser.getFormatInstructions());

console.log('question:', question)
try {
    console.log("🤔 正在调用大模型（使用 JsonOutputParser）...\n");

    const response = await model.invoke(question); // 调用大模型，传入完整问题

    console.log("📤 模型原始响应:\n");
    console.log(response.content); // 打印模型原始输出（此时还是 JSON 文本字符串）

    const result = await parser.parse(response.content); // 用 JsonOutputParser 把文本解析成 JS 对象

    console.log("✅ JsonOutputParser 自动解析的结果:\n");
    console.log(result);
    console.log(`姓名: ${result.name}`);
    console.log(`出生年份: ${result.birth_year}`);
    console.log(`国籍: ${result.nationality}`);
    console.log(`著名理论: ${result.famous_theory}`);
    console.log(`主要成就:`, result.major_achievements);

} catch (error) {
    console.error("❌ 错误:", error.message);
}
