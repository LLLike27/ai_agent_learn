/**
 * 文件：stream/xml-output-parser.mjs
 * 演示：使用 LangChain 的 XMLOutputParser 解析模型输出的 XML 文本。
 * 思路：在提示词里拼接 parser 生成的"请按如下 XML 结构输出"说明，
 *       模型返回带 <name>/<birth_year> 等标签的 XML 文本，再用 parser.parse() 转成对象。
 */
import 'dotenv/config'; // 加载 .env 环境变量
import { ChatOpenAI } from '@langchain/openai'; // LangChain 大模型客户端
import { XMLOutputParser } from '@langchain/core/output_parsers'; // XML 输出解析器：把模型返回的 XML 文本解析成对象

// 初始化模型
const model = new ChatOpenAI({
    modelName: process.env.OPENAI_MODEL_NAME, // 模型名称，从 .env 读取
    apiKey: process.env.OPENAI_API_KEY, // API 密钥，从 .env 读取
    temperature: 0, // 温度 0，输出稳定
    configuration: {
        baseURL: process.env.OPENAI_BASE_URL, // 自定义接口地址
    },
});

const parser = new XMLOutputParser(); // 创建 XML 解析器

// 问题 + parser 生成的"请按如下 XML 结构输出"格式说明
const question = `请提取以下文本中的人物信息：阿尔伯特·爱因斯坦出生于 1879 年，是一位伟大的物理学家。

${parser.getFormatInstructions()}`; // getFormatInstructions()：生成引导模型输出指定 XML 标签的提示词

console.log('question:', question);

try {
    console.log("🤔 正在调用大模型（使用 XMLOutputParser）...\n");

    const response = await model.invoke(question); // 调用大模型

    console.log("📤 模型原始响应:\n");
    console.log(response.content); // 打印模型返回的 XML 文本

    const result = await parser.parse(response.content); // 用 XMLOutputParser 把 XML 文本解析成对象

    console.log("\n✅ XMLOutputParser 自动解析的结果:\n");
    console.log(result);

} catch (error) {
    console.error("❌ 错误:", error.message);
}
