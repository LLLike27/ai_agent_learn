/**
 * 文件：stream/stream-tool-calls-raw.mjs
 * 演示：流式 Tool Calls 的"原始数据"形态。
 * 思路：不经过解析器，直接看模型流式返回的 chunk.tool_call_chunks 原始片段——
 *       每个 chunk 里带的是 tool_call_chunks[0].args 的字符串增量片段，
 *       把所有片段按顺序拼起来就是完整的 JSON 参数文本。
 */
import 'dotenv/config'; // 加载 .env 环境变量
import { ChatOpenAI } from '@langchain/openai'; // LangChain 大模型客户端
import { z } from 'zod'; // 数据校验库，用于声明工具入参结构

const model = new ChatOpenAI({
    modelName: process.env.OPENAI_MODEL_NAME, // 模型名称，从 .env 读取
    apiKey: process.env.OPENAI_API_KEY, // API 密钥，从 .env 读取
    temperature: 0, // 温度 0，输出稳定
    configuration: {
        baseURL: process.env.OPENAI_BASE_URL, // 自定义接口地址
    },
});

// 定义结构化输出的 schema（作为工具参数）
const scientistSchema = z.object({
    name: z.string().describe("科学家的全名"),
    birth_year: z.number().describe("出生年份"),
    death_year: z.number().optional().describe("去世年份，如果还在世则不填"),
    nationality: z.string().describe("国籍"),
    fields: z.array(z.string()).describe("研究领域列表"),
    achievements: z.array(z.string()).describe("主要成就"),
    biography: z.string().describe("简短传记")
});

// 绑定工具到模型：模型以"工具调用"形式输出结构化数据
const modelWithTool = model.bindTools([
    {
        name: "extract_scientist_info",
        description: "提取和结构化科学家的详细信息",
        schema: scientistSchema
    }
]);

console.log("🌊 流式 Tool Calls 演示 - 直接打印原始 tool_calls_chunk\n");

try {
    // 开启流式输出：此时返回的是原始 chunk，没有经过解析器
    const stream = await modelWithTool.stream("详细介绍牛顿的生平和成就");

    console.log("📡 实时输出流式 tool_calls_chunk:\n");

    let chunkIndex = 0;

    for await (const chunk of stream) {
        chunkIndex++;
        // console.log(chunk);
        // 直接打印每个 chunk 的 tool_calls 信息
        // tool_call_chunks：工具调用的原始增量块；args 是尚未拼完的 JSON 字符串片段
        if (chunk.tool_call_chunks && chunk.tool_call_chunks.length > 0) {
            process.stdout.write(chunk.tool_call_chunks[0].args || ''); // 逐块打印参数片段
        }
    }

    console.log("\n\n✅ 流式输出完成");

} catch (error) {
    console.error("\n❌ 错误:", error.message);
    console.error(error);
}
