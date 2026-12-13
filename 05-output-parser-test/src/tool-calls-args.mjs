/**
 * 文件：tool-calls-args.mjs
 * 演示：通过"工具调用（tool calling）"实现结构化输出。
 * 思路：把 zod schema 绑成一个工具（bindTools），模型会以"调用工具"的形式把结构化数据
 *       放在 tool_calls[0].args 里返回，直接拿到对象，无需 JSON.parse。
 */
import 'dotenv/config'; // 加载 .env 环境变量
import { ChatOpenAI } from '@langchain/openai'; // LangChain 大模型客户端
import { z } from 'zod'; // 数据校验库，用于声明工具的入参结构

const model = new ChatOpenAI({
    modelName: process.env.OPENAI_MODEL_NAME, // 模型名称，从 .env 读取
    apiKey: process.env.OPENAI_API_KEY, // API 密钥，从 .env 读取
    temperature: 0, // 温度 0，输出稳定
    configuration: {
        baseURL: process.env.OPENAI_BASE_URL, // 自定义接口地址
    },
});

// 定义结构化输出的 schema：作为工具的参数结构
const scientistSchema = z.object({
    name: z.string().describe("科学家的全名"),
    birth_year: z.number().describe("出生年份"),
    nationality: z.string().describe("国籍"),
    fields: z.array(z.string()).describe("研究领域列表"),
});

// 把 schema 绑定成工具：模型会被要求通过"调用该工具"来填充结构化数据
const modelWithTool = model.bindTools([
    {
        name: "extract_scientist_info", // 工具名
        description: "提取和结构化科学家的详细信息", // 工具说明：告诉模型这个工具干什么
        schema: scientistSchema // 工具入参的结构约束
    }
]);

// 调用模型：因绑定工具，模型会生成 tool_use，而不是普通文本
const response = await modelWithTool.invoke("介绍一下爱因斯坦");

console.log('response.tool_calls:', response.tool_calls) // 打印模型生成的工具调用列表
// 获取结构化结果：第一个工具调用的 args 就是符合 schema 的对象
const result = response.tool_calls[0].args;

console.log("结构化结果:", JSON.stringify(result, null, 2));
console.log(`\n姓名: ${result.name}`);
console.log(`出生年份: ${result.birth_year}`);
console.log(`国籍: ${result.nationality}`);
console.log(`研究领域: ${result.fields.join(', ')}`);
