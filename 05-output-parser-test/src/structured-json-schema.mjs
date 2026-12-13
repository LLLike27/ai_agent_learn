/**
 * 文件：structured-json-schema.mjs
 * 演示：使用"原生 JSON Schema"约束模型输出（response_format: {type:"json_schema"}）。
 * 思路：用 zod 定义字段结构 -> 通过 z.toJSONSchema() 转成标准 JSON Schema ->
 *       放进模型参数 modelKwargs.response_format 中，让模型接口层强制输出合法 JSON，再手动 JSON.parse。
 */
import 'dotenv/config'; // 加载 .env 环境变量（API Key、模型名、接口地址）
import { ChatOpenAI } from '@langchain/openai'; // LangChain 封装的大模型客户端
import chalk from 'chalk'; // 终端彩色文字库，让日志更好看
import { z } from 'zod'; // 数据校验库，用来声明输出结构
import { HumanMessage, SystemMessage } from '@langchain/core/messages'; // LangChain 的消息类型（人/系统）

// 用 zod 声明期望的结构化输出：每个字段用 describe() 描述含义，模型会参考它填值
const scientistSchema = z.object({
    name: z.string().describe("科学家的全名"),
    birth_year: z.number().describe("出生年份"),
    field: z.string().describe("主要研究领域"),
    achievements: z.array(z.string()).describe("主要成就列表")
}).strict(); // strict()：禁止出现 schema 之外的字段

// Zod v4 内置 toJSONSchema() 方法，不再需要 zod-to-json-schema 包
const nativeJsonSchema = scientistSchema.toJSONSchema(); // 把 zod 结构转成标准 JSON Schema 对象

const model = new ChatOpenAI({
    modelName: process.env.OPENAI_MODEL_NAME1, // 模型名称，从 .env 读取
    temperature: 0, // 温度设为 0，输出稳定
    apiKey: process.env.OPENAI_API_KEY1, // API 密钥，从 .env 读取
    configuration: {
        baseURL: process.env.OPENAI_BASE_URL1, // 自定义接口地址
    },
    modelKwargs: { // 通过 modelKwargs 传入模型原生参数 这个原生参数 有些模型是不支持的 有些模型支持
        response_format: { // response_format：请求模型按指定格式输出（OpenAI 兼容）
            type: "json_schema", // 指定输出为符合 JSON Schema 的 JSON
            json_schema: {
                name: "scientist_info", // 该 schema 的名字，仅用于标识
                strict: true, // 严格模式：输出必须完全匹配 schema
                schema: nativeJsonSchema // 这里传入转换后的标准 JSON Schema 对象
            }
        }
    }
});

// 测试函数：发起一次带 JSON Schema 约束的请求，并打印结果
async function testNativeJsonSchema() {
    console.log(chalk.bgMagenta("🧪 测试原生 JSON Schema 模式...\n"));

    // 传入"系统消息 + 用户消息"数组，而不是纯文本
    const res = await model.invoke([
        new SystemMessage("你是一个信息提取助手，请直接返回 JSON 数据。"), // 系统消息：设定角色与要求
        new HumanMessage("介绍一下杨振宁") // 用户消息：具体要提取的目标
    ]);

    console.log(chalk.green("\n✅ 收到响应 (纯净 JSON):"));
    console.log(res.content);

    const data = JSON.parse(res.content); // 因为接口层已按 JSON Schema 约束，返回的是纯净 JSON，可直接解析
    console.log(chalk.cyan("\n📋 解析后的对象:"));
    console.log(data);
}

testNativeJsonSchema().catch(console.error);
