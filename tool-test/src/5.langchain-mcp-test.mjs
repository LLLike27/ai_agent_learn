// ============================================
// LangChain MCP 客户端测试示例
// 演示通过 @langchain/mcp-adapters 连接自定义 MCP Server，
// 获取其工具和资源，然后用 Agent 循环执行任务
// ============================================

// 导入环境变量配置
import 'dotenv/config';
// MultiServerMCPClient：LangChain 的 MCP 适配器，可连接多个 MCP Server 并获取工具
import { MultiServerMCPClient } from '@langchain/mcp-adapters';
// ChatAnthropic：Anthropic（Claude）模型封装（当前被注释，可切换使用）
import { ChatAnthropic } from '@langchain/anthropic';
// ChatOpenAI：OpenAI 兼容模型封装（实际使用）
import { ChatOpenAI } from '@langchain/openai';
// chalk：终端彩色输出
import chalk from 'chalk';
// 消息类型：系统提示、用户消息、工具结果
import { HumanMessage, SystemMessage, ToolMessage } from '@langchain/core/messages';

// 当前使用的模型：OpenAI 兼容接口
const model = new ChatOpenAI({
    modelName: process.env.OPENAI_MODEL_NAME,
    apiKey: process.env.OPENAI_API_KEY,
    temperature: 0,
    configuration: {
        baseURL: process.env.OPENAI_BASE_URL,
    },
});
// 备用模型：Anthropic Claude（可通过环境变量切换）
// const model = new ChatAnthropic({
//     model: process.env.ANTHROPIC_MODEL || "",
//     apiKey: process.env.ANTHROPIC_API_KEY,
//     temperature: 0,
//     configuration: {
//         baseURL: process.env.ANTHROPIC_BASE_URL,
//     },
// });

// 创建 MCP 多服务器客户端，连接一个本地 MCP Server
const mcpClient = new MultiServerMCPClient({
    mcpServers: {
        // 服务器标识名：'my-mcp-server'，对应 4.my-mcp-server.mjs
        'my-mcp-server': {
            command: "node", // 启动命令：node
            args: [          // 启动参数：MCP Server 脚本路径
                "./src/4.my-mcp-server.mjs"
            ]
        }
    }
});

// getTools() 从 MCP Server 获取所有注册的工具，转为 LangChain 工具格式
const tools = await mcpClient.getTools();
// console.log(tools);

// 将获取到的 MCP 工具绑定到模型
const modelWithTools = model.bindTools(tools);
// console.log(modelWithTools);

// listResources() 获取 MCP Server 注册的所有资源（Resource）
const res = await mcpClient.listResources();
console.log(res);
// 读取所有资源的内容，拼接成字符串
let resourceContent = '';
for (const [serverName, resources] of Object.entries(res)) {
    for (const resource of resources) {
        // readResource() 按资源 URI 读取具体内容
        const content = await mcpClient.readResource(serverName, resource.uri);
        logging: console.log(chalk.green(`MCP Server ${serverName} 资源 ${resource.uri} 内容:\n`), content[0].text);
        resourceContent += content[0].text;
    }
}
logging: console.log(chalk.green('MCP Server 资源内容:\n'), resourceContent);
// Agent 执行函数：与 3.mini-cursor.mjs 中的模式相同
async function runAgentWithTools(query, maxIterations = 30) {
    const messages = [
        // 把 MCP Server 的资源内容作为系统提示的一部分注入
        new SystemMessage(resourceContent),
        new HumanMessage(query)
    ];

    // Agent 循环：最多迭代 maxIterations 轮
    for (let i = 0; i < maxIterations; i++) {
        console.log(chalk.bgGreen(`⏳ 正在等待 AI 思考...`));
        const response = await modelWithTools.invoke(messages);
        messages.push(response);

        // 无工具调用时任务完成，返回最终回答
        if (!response.tool_calls || response.tool_calls.length === 0) {
            console.log(`\n✨ AI 最终回复:\n${response.content}\n`);
            return response.content;
        }

        console.log(chalk.bgBlue(`🔍 检测到 ${response.tool_calls.length} 个工具调用`));
        console.log(chalk.bgBlue(`🔍 工具调用: ${response.tool_calls.map(t => t.name).join(', ')}`));
        // 执行工具调用
        for (const toolCall of response.tool_calls) {
            const foundTool = tools.find(t => t.name === toolCall.name);
            if (foundTool) {
                const toolResult = await foundTool.invoke(toolCall.args);
                messages.push(new ToolMessage({
                    content: toolResult,
                    tool_call_id: toolCall.id,
                }));
            }
        }
    }

    return messages[messages.length - 1].content;
}


// 运行 Agent：查询用户 001 的信息
await runAgentWithTools("查一下用户 001 的信息");
// await runAgentWithTools("MCP Server 的使用指南是什么");

// 关闭 MCP 客户端连接，释放资源
await mcpClient.close();
