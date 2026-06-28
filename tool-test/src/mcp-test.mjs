import 'dotenv/config';
import { MultiServerMCPClient } from '@langchain/mcp-adapters';
import { ChatAnthropic } from '@langchain/anthropic';
import chalk from 'chalk';
import { HumanMessage, SystemMessage, ToolMessage } from '@langchain/core/messages';

const model = new ChatAnthropic({
    model: process.env.ANTHROPIC_MODEL || "",
    apiKey: process.env.ANTHROPIC_API_KEY,
    temperature: 0,
    configuration: {
        baseURL: process.env.ANTHROPIC_BASE_URL,
    },
});

const mcpClient = new MultiServerMCPClient({
    mcpServers: {
        'my-mcp-server': {
            command: "node",
            args: [
                "./src/my-mcp-server.mjs"
            ]
        },
        "amap-maps-streamableHTTP": {
             "url": "https://mcp.amap.com/mcp?key=" + process.env.AMAP_MAPS_API_KEY
        },
        "filesystem": {
            "command": "npx",
            "args": [
                "-y",
                "@modelcontextprotocol/server-filesystem",
                ...(process.env.ALLOWED_PATHS.split(',') || [])
            ]
        },
        "chrome-devtools": {
            "command": "npx",
            "args": [
                "-y",
                "chrome-devtools-mcp@latest"
            ]
        },
    }
});

const tools = await mcpClient.getTools();
const modelWithTools = model.bindTools(tools);

// 延时函数
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

async function runAgentWithTools(query, maxIterations = 30) {
    const messages = [
        new HumanMessage(query)
    ];

    for (let i = 0; i < maxIterations; i++) {
        console.log(chalk.bgGreen(`⏳ 正在等待 AI 思考...`));
        const response = await modelWithTools.invoke(messages);
        messages.push(response);

        // 检查是否有工具调用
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
                try {
                    // [控制台标识] 工具执行前延时
                    await sleep(1000);
                    const toolResult = await foundTool.invoke(toolCall.args);

                    // 确保 content 是字符串类型
                    let contentStr;
                    if (typeof toolResult === 'string') {
                        contentStr = toolResult;
                    } else if (toolResult && toolResult.text) {
                        // 如果返回对象有 text 字段，优先使用
                        contentStr = toolResult.text;
                    }

                    messages.push(new ToolMessage({
                        content: contentStr,
                        tool_call_id: toolCall.id,
                    }));
                } catch (error) {
                    console.log(chalk.bgRed(`[控制台标识] ❌ 工具调用失败: ${toolCall.name}`));
                    console.log(chalk.red(`   错误: ${error.message}`));
                    // 向 AI 报告错误，让它能够继续或调整策略
                    messages.push(new ToolMessage({
                        content: `工具 ${toolCall.name} 执行失败: ${error.message}`,
                        tool_call_id: toolCall.id,
                        is_error: true,
                    }));
                }
            }
        }
    }

    return messages[messages.length - 1].content;
}

// await runAgentWithTools("北京南站附近的5个酒店，以及去的路线");
// await runAgentWithTools("北京南站附近的5个酒店，以及去的路线，路线规划生成文档保存到 D:\Chapter 的一个 md 文件");
// await runAgentWithTools("北京南站附近的酒店，最近的 3 个酒店，拿到酒店图片，打开浏览器，展示每个酒店的图片，每个 tab 一个 url 展示，并且在把那个页面标题改为酒店名");

// [控制台标识] 高德地图API今日已超限，改用本地服务测试
console.log(chalk.bgYellow('[控制台标识] ℹ️ 高德地图API今日配额已超限，改用本地MCP Server和文件系统测试'));
await runAgentWithTools("查询用户001的信息，然后把结果保存到 D:\\Chapter\\user_001.md 文件中");

// await mcpClient.close();
