// ============================================
// LangChain 工具调用（Tool Calling）完整示例
// 演示如何让 LLM 调用自定义工具（read_file）来读取文件并解释代码
// 包含完整的 "工具调用循环"：LLM -> 执行工具 -> 结果回传 -> LLM
// ============================================

// 导入环境变量配置（从 .env 文件读取 API Key 等配置）
import 'dotenv/config';
// ChatOpenAI：LangChain 的 OpenAI 兼容聊天模型
import { ChatOpenAI } from '@langchain/openai';
// tool()：LangChain 工具定义函数，用于将普通函数包装成 LLM 可调用的工具
import { tool } from '@langchain/core/tools';
// 三类消息类型：SystemMessage（系统提示）、HumanMessage（用户消息）、ToolMessage（工具执行结果）
import { HumanMessage, SystemMessage, ToolMessage } from '@langchain/core/messages';
// Node.js 内置异步文件系统模块
import fs from 'node:fs/promises';
// Zod：数据验证库，用于定义工具输入参数的 schema（类型和约束）
import { z } from 'zod';

// 创建聊天模型实例，temperature=0 保证输出最确定
const model = new ChatOpenAI({
    modelName: process.env.OPENAI_MODEL_NAME,
    apiKey: process.env.OPENAI_API_KEY,
    temperature: 0, // 0 = 最保守/确定的输出
    configuration: {
        baseURL: process.env.OPENAI_BASE_URL,
    },
});

// 使用 tool() 定义一个"读取文件"的工具
// 第一个参数：工具的执行函数，LLM 决定调用时执行此函数
// 第二个参数：工具的元数据（名称、描述、参数 schema）
const readFileTool = tool(
    async ({ filePath }) => {
        // fs.readFile() 异步读取文件内容，'utf-8' 指定编码
        const content = await fs.readFile(filePath, 'utf-8');
        console.log(` [工具调用] read_file("${filePath}") - 成功读取${content.length}字节`);
        // 返回结果给 LLM，LLM 基于此结果生成最终回答
        return `文件内容:\n${content}`;
    },
    {
        name: 'read_file', // 工具名称，LLM 通过此名称调用
        description: '用此工具来读取文件内容。当用户要求读取文件、查看代码、分析文件内容时，调用此工具。输入文件路径（可以是相对路径或绝对路径）。',
        // Zod schema 定义输入参数的结构
        schema: z.object({
            filePath: z.string().describe('要读取的文件路径'),
        }),
    }
);

// 工具数组，可以注册多个工具
const tools = [
    readFileTool
];

// bindTools()：将工具绑定到模型，告诉 LLM 有哪些工具可用
// 绑定后模型返回的响应中可能包含 tool_calls 字段
const modelWithTools = model.bindTools(tools);

// 消息数组，包含系统提示和用户问题
const messages = [
    // SystemMessage：设定 LLM 的角色和行为规则
    new SystemMessage(`你是一个代码助手，可以使用工具读取文件并解释代码。

工作流程：
1. 用户要求读取文件时，立即调用 read_file 工具
2. 等待工具返回文件内容
3. 基于文件内容进行分析和解释

可用工具：
- read_file: 读取文件内容（使用此工具来获取文件内容）
`),
    // HumanMessage：用户输入的问题
    new HumanMessage('请读取 src/2.tool-file-read.mjs 文件内容并解释代码')
];

// 第一轮调用：发送消息给 LLM，获取响应
let response = await modelWithTools.invoke(messages);
console.log(response);

// 将 LLM 的响应加入消息历史，保持对话上下文
messages.push(response);

// 工具调用循环：只要 LLM 返回了 tool_calls，就执行工具并回传结果
while (response.tool_calls && response.tool_calls.length > 0) {

    console.log(`\n[检测到 ${response.tool_calls.length} 个工具调用]`);

    // 使用 Promise.all 并行执行所有工具调用
    const toolResults = await Promise.all(
        response.tool_calls.map(async (toolCall) => {
            // 根据工具名称找到对应的工具实例
            const tool = tools.find(t => t.name === toolCall.name);
            if (!tool) {
                return `错误: 找不到工具${toolCall.name}`;
            }

            console.log(` [执行工具]${toolCall.name}(${JSON.stringify(toolCall.args)})`);
            try {
                // tool.invoke() 执行工具，传入参数
                const result = await tool.invoke(toolCall.args);
                return result;
            } catch (error) {
                return `错误:${error.message}`;
            }
        })
    );

    // 将工具执行结果构造成 ToolMessage 并添加到消息历史
    // ToolMessage 需要关联 tool_call_id，LLM 靠此匹配哪个结果对应哪个调用
    response.tool_calls.forEach((toolCall, index) => {
        messages.push(
            new ToolMessage({
                content: toolResults[index], // 工具返回的内容
                tool_call_id: toolCall.id,   // 关联的工具调用 ID
            })
        );
    });

    // 再次调用 LLM，传入包含工具结果的完整历史
    // LLM 基于工具结果生成最终回答，或继续调用更多工具
    response = await modelWithTools.invoke(messages);
}

// 当 LLM 不再调用工具时，response.content 就是最终回答
console.log('\n[最终回复]');
console.log(response.content);