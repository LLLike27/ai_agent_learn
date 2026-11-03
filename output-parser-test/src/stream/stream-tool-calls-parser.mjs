/**
 * 文件：stream/stream-tool-calls-parser.mjs
 * 演示：流式 Tool Calls + 增量 JSON 解析（JsonOutputToolsParser）。
 * 思路：把绑定工具后的模型用 pipe() 挂上解析器组成 chain；chain.stream() 流式输出时，
 *       解析器会把"尚未完成的 partial JSON"尽量解析成对象（chunk 是工具调用数组），
 *       每来一个新块就尝试解析一次，从而实现在参数还没生成完时也能实时输出。
 */
import 'dotenv/config'; // 加载 .env 环境变量
import { ChatOpenAI } from '@langchain/openai'; // LangChain 大模型客户端
import { JsonOutputToolsParser } from '@langchain/core/output_parsers/openai_tools'; // 工具调用 JSON 解析器（支持 partial 解析）
import { z } from 'zod'; // 数据校验库，用于声明工具入参结构

const model = new ChatOpenAI({
    modelName: process.env.OPENAI_MODEL_NAME1, // 模型名称，从 .env 读取
    apiKey: process.env.OPENAI_API_KEY1, // API 密钥，从 .env 读取
    temperature: 0, // 温度 0，输出稳定
    configuration: {
        baseURL: process.env.OPENAI_BASE_URL1, // 自定义接口地址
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

// 绑定工具到模型：模型将以"工具调用"形式输出结构化数据
const modelWithTool = model.bindTools([
    {
        name: "extract_scientist_info",
        description: "提取和结构化科学家的详细信息",
        schema: scientistSchema
    }
]);

// 1. 绑定工具并挂载解析器：pipe() 把模型输出接上解析器，组成一个处理链 chain
const parser = new JsonOutputToolsParser(); // 该解析器支持 partial JSON（流式增量解析）
const chain = modelWithTool.pipe(parser);

try {
    // 2. 开启流：chain.stream() 输出的每个 chunk 都是"解析后的工具调用数组"
    const stream = await chain.stream("详细介绍牛顿的生平和成就");

    let lastContent = ""; // 记录已打印的完整内容（用于只输出新增部分）
    let finalResult = null; // 存储最终的完整结果

    console.log("📡 实时输出流式内容:\n");

    // 遍历每个已解析块：随着更多参数到达，args 会越来越完整
    for await (const chunk of stream) {
        // console.log(chunk);

        if (chunk.length > 0) {
            const toolCall = chunk[0]; // 取第一个工具调用（当前块）

            // 获取当前工具调用的完整参数内容（格式化后的 JSON 字符串）
            const currentContent = JSON.stringify(toolCall.args || {}, null, 2);

            // 只输出比上次多出来的那一段，避免重复打印
            if (currentContent.length > lastContent.length) {
                const newText = currentContent.slice(lastContent.length); // 截取新增片段
                process.stdout.write(newText); // 实时输出到控制台
                lastContent = currentContent; // 更新已读进度
            }

            console.log(toolCall.args); // 打印当前解析到的参数对象
        }
    }

    console.log("\n\n✅ 流式输出完成");

} catch (error) {
    console.error("\n❌ 错误:", error.message);
    console.error(error);
}