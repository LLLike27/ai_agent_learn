// ============================================
// 读文件的 Tool 示例（命令行交互版）
// 演示如何使用 LangChain 让 LLM 调用工具来读取文件
// 与 2.tool-file-read.mjs 相比，多出 readline 命令行交互：
// 由用户在控制台输入问题，而不是写死在代码里
// ============================================

// 导入环境变量配置（从 .env 文件读取 API Key 等配置）
import 'dotenv/config';

// LangChain 核心依赖
import { ChatOpenAI } from '@langchain/openai';  // OpenAI 兼容的聊天模型
import { tool } from '@langchain/core/tools';      // 工具定义函数
import { HumanMessage, SystemMessage, ToolMessage } from '@langchain/core/messages';  // 消息类型

// Node.js 内置模块
import fs from 'node:fs/promises';  // 异步文件系统操作
import readline from 'node:readline';  // 命令行交互模块，用于获取用户输入

// Zod - TypeScript/JavaScript 的数据验证库，用于定义工具参数的 schema
import { z } from 'zod';

// ============================================
// 1. 初始化 LLM 模型
// ============================================
const model = new ChatOpenAI({
    modelName: process.env.OPENAI_MODEL_NAME || "qwen-coder-turbo",  // 模型名称，默认使用通义千问
    apiKey: process.env.OPENAI_API_KEY,                        // API 密钥
    temperature: 0,  // 温度参数：0 = 输出最确定/保守，1 = 输出更随机/创造性
    configuration: {
        baseURL: process.env.OPENAI_BASE_URL,  // API 基础 URL（兼容 OpenAI 格式的其他服务）
    },
});

// ============================================
// 2. 定义工具 (Tool)
// ============================================
// tool() 函数接收两个参数：
//   - 第一个：工具的执行函数（实际逻辑）
//   - 第二个：工具的元数据（名称、描述、参数 schema）
const readFileTool = tool(
    // 工具执行函数：当 LLM 决定调用此工具时，这个函数会被执行
    async ({ filePath }) => {
        // 读取文件内容
        const content = await fs.readFile(filePath, 'utf-8');
        console.log(`[工具调用] read_file("${filePath}") - 成功读取${content.length}字节`);
        // 返回结果给 LLM，LLM 会基于这个结果生成最终回答
        return `文件内容:\n${content}`;
    },
    {
        // 工具名称：LLM 通过这个名称来调用工具
        name: 'read_file',
        // 工具描述：告诉 LLM 这个工具能做什么、何时应该使用它
        // 描述越清晰，LLM 越能正确判断何时调用
        description: '用此工具来读取文件内容。当用户要求读取文件、查看代码、分析文件内容时，调用此工具。输入文件路径（可以是相对路径或绝对路径）。',
        // 参数 schema：使用 Zod 定义输入参数的结构和类型
        schema: z.object({
            filePath: z.string().describe('要读取的文件路径'),  // 必填参数，字符串类型
        }),
    }
);

// 查看工具的类型（会输出 "object"，因为工具是一个对象）
console.log('type:' + typeof readFileTool);

// ============================================
// 3. 将工具注册到模型
// ============================================
// 工具数组：可以注册多个工具
const tools = [
    readFileTool
];

// 绑定工具到模型：告诉模型有哪些工具可以使用
// 绑定后，模型返回的响应中可能包含 tool_calls（工具调用请求）
const modelWithTools = model.bindTools(tools);

// ============================================
// 4. 获取用户输入并构造消息
// ============================================

// 创建 readline 接口，用于命令行交互
const rl = readline.createInterface({
    input: process.stdin,   // 标准输入
    output: process.stdout  // 标准输出
});

// 封装一个 Promise 版本的 question 函数
const askQuestion = (query) => new Promise((resolve) => rl.question(query, resolve));

// 获取用户输入
const userInput = await askQuestion('[请输入你的问题] ');

// 关闭 readline 接口
rl.close();

// 消息数组：包含系统提示和用户问题
const messages = [
    // SystemMessage：系统提示，定义 LLM 的角色和行为规则
    new SystemMessage(`你是一个代码助手，可以使用工具读取文件并解释代码。

工作流程：
1. 用户要求读取文件时，立即调用 read_file 工具
2. 等待工具返回文件内容
3. 基于文件内容进行分析和解释

可用工具：
- read_file: 读取文件内容（使用此工具来获取文件内容）
`),
    // HumanMessage：用户手动输入的问题
    new HumanMessage(userInput)
];

// 调用模型，发送消息
// invoke() 是异步方法，返回模型的响应
let response = await modelWithTools.invoke(messages);
console.log('[调用模型，发送消息]');
console.log(response);


// 将模型响应添加到消息历史（保持对话上下文完整）
messages.push(response);

// ============================================
// 5. 工具调用循环（核心机制）
// ============================================
// LLM 可能会返回一个或多个 tool_calls，表示它想要调用工具
// 我们需要：执行工具 → 将结果返回给 LLM → LLM 继续处理
// 这个循环会持续，直到 LLM 不再需要调用工具为止

// 记录是否发生了工具调用
let hadToolCalls = false;

while (response.tool_calls && response.tool_calls.length > 0) {
    hadToolCalls = true;
    console.log(`\n[检测到 ${response.tool_calls.length} 个工具调用]`);

    // 执行所有工具调用（使用 Promise.all 并行执行，提高效率）
    const toolResults = await Promise.all(
        response.tool_calls.map(async (toolCall) => {
            // 根据工具名称找到对应的工具实例
            const tool = tools.find(t => t.name === toolCall.name);

            if (!tool) {
                return `错误: 找不到工具 ${toolCall.name}`;
            }

            // 打印工具调用信息
            console.log(`  [执行工具] ${toolCall.name}(${JSON.stringify(toolCall.args)})`);

            try {
                // 调用工具，传入参数
                const result = await tool.invoke(toolCall.args);
                return result;
            } catch (error) {
                return `错误: ${error.message}`;
            }
        })
    );

    // 将工具执行结果添加到消息历史
    // ToolMessage 需要关联对应的 tool_call_id，这样 LLM 知道哪个结果对应哪个调用
    response.tool_calls.forEach((toolCall, index) => {
        messages.push(
            new ToolMessage({
                content: toolResults[index],      // 工具返回的内容
                tool_call_id: toolCall.id,         // 关联的工具调用 ID
            })
        );
    });

    // 再次调用模型，传入包含工具结果的完整消息历史
    // LLM 会基于工具结果生成最终回答，或者继续调用更多工具
    console.log('\n[正在生成回答...]');
    response = await modelWithTools.invoke(messages);
}

// ============================================
// 6. 输出最终结果
// ============================================
// 当 LLM 不再调用工具时，response.content 就是最终的回答
console.log('\n[最终回复]');
console.log(response.content || '(LLM 未返回内容)');