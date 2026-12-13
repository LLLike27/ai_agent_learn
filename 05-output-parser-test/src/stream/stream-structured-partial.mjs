/**
 * 文件：stream/stream-structured-partial.mjs
 * 演示：流式 + 结构化输出的结合（先把流拼完，再一次性解析）。
 * 思路：用 model.stream() 逐块接收，边收边显示；全部收完后用 StructuredOutputParser
 *       parse(fullContent) 把完整文本按 zod schema 解析成结构化对象。
 * 注意：这里展示的是"流式传输 + 结束后解析"，不是边流边解析（partial 解析见其他文件）。
 */
import 'dotenv/config'; // 加载 .env 环境变量
import { ChatOpenAI } from '@langchain/openai'; // LangChain 大模型客户端
import { StructuredOutputParser } from '@langchain/core/output_parsers'; // 结构化输出解析器
import { z } from 'zod'; // 数据校验库，用于声明输出结构

const model = new ChatOpenAI({
    modelName: process.env.OPENAI_MODEL_NAME, // 模型名称，从 .env 读取
    apiKey: process.env.OPENAI_API_KEY, // API 密钥，从 .env 读取
    temperature: 0, // 温度 0，输出稳定
    configuration: {
        baseURL: process.env.OPENAI_BASE_URL, // 自定义接口地址
    },
});

// 使用 zod 定义结构化输出格式
const schema = z.object({
    name: z.string().describe("姓名"),
    birth_year: z.number().describe("出生年份"),
    death_year: z.number().describe("去世年份"),
    nationality: z.string().describe("国籍"),
    occupation: z.string().describe("职业"),
    famous_works: z.array(z.string()).describe("著名作品列表"),
    biography: z.string().describe("简短传记")
});

// 由 zod schema 创建解析器（getFormatInstructions 会生成"按 JSON 输出"的提示词）
const parser = StructuredOutputParser.fromZodSchema(schema);

// 问题 + 格式指令，引导模型输出符合 schema 的 JSON
const prompt = `详细介绍莫扎特的信息。\n\n${parser.getFormatInstructions()}`;

console.log("🌊 流式结构化输出演示\n");

try {
    const stream = await model.stream(prompt); // 发起流式请求

    let fullContent = ''; // 累积完整文本
    let chunkCount = 0;

    console.log("📡 接收流式数据:\n");

    for await (const chunk of stream) {
        chunkCount++;
        const content = chunk.content; // 当前块的文本片段
        fullContent += content; // 拼接到完整内容

        process.stdout.write(content); // 实时显示流式文本
    }

    console.log(`\n\n✅ 共接收 ${chunkCount} 个数据块\n`);

    // 解析完整内容为结构化数据（全部收完后才解析）
    const result = await parser.parse(fullContent);

    console.log("📊 解析后的结构化结果:\n");
    console.log(JSON.stringify(result, null, 2));

    console.log("\n📝 格式化输出:");
    console.log(`姓名: ${result.name}`);
    console.log(`出生年份: ${result.birth_year}`);
    console.log(`去世年份: ${result.death_year}`);
    console.log(`国籍: ${result.nationality}`);
    console.log(`职业: ${result.occupation}`);
    console.log(`著名作品: ${result.famous_works.join(', ')}`);
    console.log(`传记: ${result.biography}`);

} catch (error) {
    console.error("\n❌ 错误:", error.message);
}
