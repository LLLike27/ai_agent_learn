
import 'dotenv/config';
import { ChatOpenAI } from '@langchain/openai';
import { tool } from '@langchain/core/tools';
import { HumanMessage, SystemMessage, ToolMessage } from '@langchain/core/messages';
import fs from 'node:fs/promises';
import { z } from 'zod';
const model = new ChatOpenAI({
    modelName: process.env.OPENAI_MODEL_NAME,
    apiKey: process.env.OPENAI_API_KEY,
    temperature: 0,
    configuration: {
        baseURL: process.env.OPENAI_BASE_URL,
    },
});
const readFileTool = tool(
    async ({ filePath }) => {
        const content = await fs.readFile(filePath, 'utf-8');
        return `文件内容：\n${content}`;
    },
    {
        name: 'read_file',
        description: '读取文件并识别文件格式',
        schema: z.object({
            filePath: z.string().describe('要读取的文件路径'),
        }),
    }
);
const tools = [
    readFileTool
];

const modelWithTools = model.bindTools(tools);
const messages = [
    new SystemMessage(`你是一个代码助手，可以使用工具读取文件并解释代码。

工作流程：
1. 用户要求读取文件时，立即调用 read_file 工具
2. 等待工具返回文件内容
3. 基于文件内容进行分析和解释

可用工具：
- read_file: 读取文件内容（使用此工具来获取文件内容）
`),
    new HumanMessage('请读取 src/2.tool-file-read.mjs 文件内容并解释代码')
];
let response = await modelWithTools.invoke(messages);
messages.push(response);
while (response.tool_calls && response.tool_calls.length > 0) {
    const toolResults = await Promise.all(
        response.tool_calls.map(async (toolCall) => {
            const tool = tools.find(t => t.name === toolCall.name);
            if (!tool) {
                return `错误: 找不到工具${toolCall.name}`;
            }
            try {
                const result = await tool.invoke(toolCall.args);
                return result;
            } catch (error) {
                return `错误:${error.message}`;
            }
        })
    );
    response.tool_calls.forEach((toolCall, index) => {
        messages.push(
            new ToolMessage({
                content: toolResults[index],
                tool_call_id: toolCall.id,
            })
        );
    });
    response = await modelWithTools.invoke(messages);
}
// 当 LLM 不再调用工具时，response.content 就是最终回答
console.log('\n[最终回复]');
console.log(response.content);