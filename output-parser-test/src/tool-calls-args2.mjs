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
    death_year: z.number().optional().describe("去世年份，如果还在世则不填"), // optional()：该字段可缺省
    nationality: z.string().describe("国籍"),
    fields: z.array(z.string()).describe("研究领域列表"), // 字符串数组
    awards: z.array( // 对象数组：奖项列表
        z.object({
            name: z.string().describe("奖项名称"),
            year: z.number().describe("获奖年份"),
            reason: z.string().optional().describe("获奖原因")
        })
    ).describe("获得的重要奖项列表"),
    major_achievements: z.array(z.string()).describe("主要成就列表"),
    famous_theories: z.array( // 对象数组：理论列表
        z.object({
            name: z.string().describe("理论名称"),
            year: z.number().optional().describe("提出年份"),
            description: z.string().describe("理论简要描述")
        })
    ).describe("著名理论列表"),
    education: z.object({ // 嵌套对象：教育背景
        university: z.string().describe("主要毕业院校"),
        degree: z.string().describe("学位"),
        graduation_year: z.number().optional().describe("毕业年份")
    }).optional().describe("教育背景"), // 整个教育背景对象也可选
    biography: z.string().describe("简短传记，100字以内")
});

// 把 schema 绑定成工具：模型会被要求通过"调用该工具"来填充结构化数据
const modelWithTool = model.bindTools([
    {
        name: "extract_scientist_info", // 工具名
        description: "提取和结构化科学家的详细信息", // 工具说明：告诉模型这个工具干什么
        schema: scientistSchema // 工具入参的结构约束
    }
]);

const question = `请介绍一下居里夫人（Marie Curie）的详细信息，包括她的教育背景、研究领域、获得的奖项、主要成就和著名理论。
`;

// 调用模型：因绑定工具，模型会生成 tool_use，而不是普通文本
const response = await modelWithTool.invoke(question);

console.log('response.tool_calls:', response.tool_calls) // 打印模型生成的工具调用列表
// 获取结构化结果：第一个工具调用的 args 就是符合 schema 的对象
const result = response.tool_calls[0].args;

console.log("📊 格式化展示:\n");
console.log(`👤 姓名: ${result.name}`);
console.log(`📅 出生年份: ${result.birth_year}`);
if (result.death_year) {
    console.log(`⚰️  去世年份: ${result.death_year}`);
}
console.log(`🌍 国籍: ${result.nationality}`);
console.log(`🔬 研究领域: ${result.fields.join(', ')}`);

console.log(`\n🎓 教育背景:`);
if (result.education) {
    console.log(`   院校: ${result.education.university}`);
    console.log(`   学位: ${result.education.degree}`);
    if (result.education.graduation_year) {
        console.log(`   毕业年份: ${result.education.graduation_year}`);
    }
}

console.log(`\n🏆 获得的奖项 (${result.awards.length}个):`);
result.awards.forEach((award, index) => {
    console.log(`   ${index + 1}. ${award.name} (${award.year})`);
    if (award.reason) {
        console.log(`      原因: ${award.reason}`);
    }
});

console.log(`\n💡 著名理论 (${result.famous_theories.length}个):`);
result.famous_theories.forEach((theory, index) => {
    console.log(`   ${index + 1}. ${theory.name}${theory.year ? ` (${theory.year})` : ''}`);
    console.log(`      ${theory.description}`);
});

console.log(`\n🌟 主要成就 (${result.major_achievements.length}个):`);
result.major_achievements.forEach((achievement, index) => {
    console.log(`   ${index + 1}. ${achievement}`);
});

console.log(`\n📖 传记:`);
console.log(`   ${result.biography}`);