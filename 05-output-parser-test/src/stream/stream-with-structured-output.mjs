/**
 * 文件：stream/stream-with-structured-output.mjs
 * 演示：withStructuredOutput() 的流式版本。
 * 思路：withStructuredOutput(schema) 内部会用"工具调用"约束模型输出；
 *       stream() 时每个 chunk 都是"已按 schema 解析好的 partial 对象"
 *       （字段随输出进度逐步补全，最后一个 chunk 最完整）。
 */
import 'dotenv/config'; // 加载 .env 环境变量
import { ChatOpenAI } from '@langchain/openai'; // LangChain 大模型客户端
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

// 生成结构化输出模型：基于 schema 自动约束模型输出
const structuredModel = model.withStructuredOutput(schema);

const prompt = `详细介绍莫扎特的信息。`;

console.log("🌊 流式结构化输出演示（withStructuredOutput）\n");

try {
    const stream = await structuredModel.stream(prompt); // 流式请求，chunk 为 partial 结构化对象

    let chunkCount = 0;
    let result = null; // 保存最后一个（最完整的）chunk

    console.log("📡 接收流式数据:\n");

    for await (const chunk of stream) {
        chunkCount++;
        result = chunk; // 每次覆盖，结束时即最新/最完整的解析结果

        console.log(`[Chunk ${chunkCount}]`);
        console.log(JSON.stringify(chunk, null, 2)); // 打印当前 partial 解析对象
    }

    console.log(`\n✅ 共接收 ${chunkCount} 个数据块\n`);

    if (result) {
        console.log("📊 最终结构化结果:\n");
        console.log(JSON.stringify(result, null, 2));

        console.log("\n📝 格式化输出:");
        console.log(`姓名: ${result.name}`);
        console.log(`出生年份: ${result.birth_year}`);
        console.log(`去世年份: ${result.death_year}`);
        console.log(`国籍: ${result.nationality}`);
        console.log(`职业: ${result.occupation}`);
        console.log(`著名作品: ${result.famous_works.join(', ')}`);
        console.log(`传记: ${result.biography}`);
    }

} catch (error) {
    console.error("\n❌ 错误:", error.message);
}
