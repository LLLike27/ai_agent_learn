/**
 * 文件：structured-output-parser2.mjs
 * 演示：StructuredOutputParser 配合 Zod Schema 的进阶用法（复杂嵌套结构）。
 * 思路：用 zod 声明包含数组、嵌套对象、可选字段的复杂结构 -> fromZodSchema() 生成解析器 ->
 *       getFormatInstructions() 拼接提示词 -> 模型输出 JSON -> parse() 解析并校验（不合法会抛 ZodError）。
 */
import 'dotenv/config'; // 加载 .env 环境变量
import { ChatOpenAI } from '@langchain/openai'; // LangChain 大模型客户端
import { StructuredOutputParser } from '@langchain/core/output_parsers'; // 结构化输出解析器
import { z } from 'zod'; // 数据校验库，用于声明复杂输出结构

// 初始化模型
const model = new ChatOpenAI({
    modelName: process.env.OPENAI_MODEL_NAME, // 模型名称，从 .env 读取
    apiKey: process.env.OPENAI_API_KEY, // API 密钥，从 .env 读取
    temperature: 0, // 温度 0，输出稳定
    configuration: {
        baseURL: process.env.OPENAI_BASE_URL, // 自定义接口地址
    },
});

// 使用 zod 定义复杂的输出结构：包括数组、嵌套对象、可选字段等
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

// 从 zod schema 创建 parser：后续既可解析输出，也会按该结构校验
const parser = StructuredOutputParser.fromZodSchema(scientistSchema);

// 问题 + 解析器生成的复杂 JSON 格式指令
const question = `请介绍一下居里夫人（Marie Curie）的详细信息，包括她的教育背景、研究领域、获得的奖项、主要成就和著名理论。

${parser.getFormatInstructions()}`;

console.log('📋 生成的提示词:\n');
console.log(question);

try {
    console.log("🤔 正在调用大模型（使用 Zod Schema）...\n");

    const response = await model.invoke(question); // 调用大模型

    console.log("📤 模型原始响应:\n");
    console.log(response.content); // 模型返回的 JSON 文本

    // 解析并校验：结果不满足 zod schema 时会抛出 ZodError
    const result = await parser.parse(response.content);

    console.log("✅ StructuredOutputParser 自动解析并验证的结果:\n");
    console.log(JSON.stringify(result, null, 2));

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

} catch (error) {
    console.error("❌ 错误:", error.message);
    if (error.name === 'ZodError') {
        console.error("验证错误详情:", error.errors);
    }
}
