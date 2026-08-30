/**
 * 文件：structured-output-parser.mjs
 * 演示：使用 LangChain 的 StructuredOutputParser 做结构化输出。
 * 思路：用 fromNamesAndDescriptions() 只给出"字段名 + 中文说明"，解析器据此生成提示词
 *       要求模型按 JSON 输出，再用 parser.parse() 把文本解析成对象。
 */
import 'dotenv/config'; // 加载 .env 环境变量
import { ChatOpenAI } from '@langchain/openai'; // LangChain 大模型客户端
import { StructuredOutputParser } from '@langchain/core/output_parsers'; // 结构化输出解析器

// 初始化模型
const model = new ChatOpenAI({
    modelName: process.env.OPENAI_MODEL_NAME, // 模型名称，从 .env 读取
    apiKey: process.env.OPENAI_API_KEY, // API 密钥，从 .env 读取
    temperature: 0, // 温度 0，输出稳定
    configuration: {
        baseURL: process.env.OPENAI_BASE_URL, // 自定义接口地址
    },
});

// 定义输出结构：只需给出字段名和说明，解析器会生成对应的 JSON 格式指令
const parser = StructuredOutputParser.fromNamesAndDescriptions({
    name: "姓名",
    birth_year: "出生年份",
    nationality: "国籍",
    major_achievements: "主要成就，用逗号分隔的字符串",
    famous_theory: "著名理论"
});

// 拼接问题与解析器自动生成的格式说明，引导模型按指定 JSON 结构输出
const question = `请介绍一下爱因斯坦的信息。

${parser.getFormatInstructions()}`; // getFormatInstructions()：生成"请按如下 JSON 结构返回"的提示词
console.log('{parser.getFormatInstructions()}:', parser.getFormatInstructions());
console.log('question:', question)

try {
    console.log("🤔 正在调用大模型（使用 StructuredOutputParser）...\n");

    const response = await model.invoke(question); // 调用大模型

    console.log("📤 模型原始响应:\n");
    console.log(response.content); // 模型返回的 JSON 文本

    const result = await parser.parse(response.content); // 解析文本为结构化对象

    console.log("\n✅ StructuredOutputParser 自动解析的结果:\n");
    console.log(result);
    console.log(`姓名: ${result.name}`);
    console.log(`出生年份: ${result.birth_year}`);
    console.log(`国籍: ${result.nationality}`);
    console.log(`著名理论: ${result.famous_theory}`);
    console.log(`主要成就: ${result.major_achievements}`);

} catch (error) {
    console.error("❌ 错误:", error.message);
}
