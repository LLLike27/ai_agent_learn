// ============================================
// 多 MCP Server 聚合测试示例
// 演示 MultiServerMCPClient 同时连接 4 个 MCP Server：
// 本地自建 server、高德地图、文件系统、Chrome DevTools，
// 并把所有来源的工具合并给 LLM 使用
// ============================================

// 导入环境变量配置
import 'dotenv/config';
// MultiServerMCPClient：LangChain 的 MCP 多服务器适配器
import { MultiServerMCPClient } from '@langchain/mcp-adapters';
// ChatOpenAI：OpenAI 兼容模型封装
import { ChatOpenAI } from '@langchain/openai';
// chalk：终端彩色输出
import chalk from 'chalk';
// 消息类型：系统提示、用户消息、工具结果
import { HumanMessage, SystemMessage, ToolMessage } from '@langchain/core/messages';

// 创建 OpenAI 兼容聊天模型
const model = new ChatOpenAI({
    modelName: process.env.OPENAI_MODEL_NAME,
    apiKey: process.env.OPENAI_API_KEY,
    temperature: 0,
    configuration: {
        baseURL: process.env.OPENAI_BASE_URL,
    },
});

// 创建 MCP 客户端并配置多个服务器
const mcpClient = new MultiServerMCPClient({
    mcpServers: {
        // 1. 本地自建 MCP Server（4.my-mcp-server.mjs）
        'my-mcp-server': {
            command: "node",
            args: [
                "./src/4.my-mcp-server.mjs"
            ]
        },
        // 2. 高德地图 MCP：通过远程 HTTP URL 连接，key 来自环境变量
        "amap-maps-streamableHTTP": {
            "url": "https://mcp.amap.com/mcp?key=" + process.env.AMAP_MAPS_API_KEY
        },
        // 3. 文件系统 MCP：用 npx 拉取官方 server，可访问的路径由环境变量控制
        "filesystem": {
            "command": "npx",
            "args": [
                "-y",
                "@modelcontextprotocol/server-filesystem",
                ...(process.env.ALLOWED_PATHS.split(',') || []) // 允许访问的路径列表
            ]
        },
        // 4. Chrome DevTools MCP：用 npx 启动浏览器自动化工具
        "chrome-devtools": {
            "command": "npx",
            "args": [
                "-y",
                "chrome-devtools-mcp@latest"
            ]
        },
    }
});

// 聚合所有 MCP Server 的工具并绑定到模型
const tools = await mcpClient.getTools();
const modelWithTools = model.bindTools(tools);

// 延时函数：sleep(ms)，用于工具调用前等待，避免请求过快被限流
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

// Agent 执行函数：与前面文件相同的工具调用循环模式
async function runAgentWithTools(query, maxIterations = 30) {
    const messages = [
        new HumanMessage(query)
    ];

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
                try {
                    // [控制台标识] 工具执行前延时
                    await sleep(1000);
                    const toolResult = await foundTool.invoke(toolCall.args);

                    // 确保 content 是字符串类型（兼容不同 MCP 工具的返回格式）
                    let contentStr;
                    if (typeof toolResult === 'string') {
                        contentStr = toolResult;
                    } else if (toolResult && toolResult.text) {
                        // 如果返回对象有 text 字段，优先使用
                        contentStr = toolResult.text;
                    }

                    // 将工具结果回传给 LLM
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
                        is_error: true, // 标记为错误消息
                    }));
                }
            }
        }
    }

    return messages[messages.length - 1].content;
}

// 以下为备选的演示用例（被注释，可切换测试）
// await runAgentWithTools("北京南站附近的5个酒店，以及去的路线");
// await runAgentWithTools("北京南站附近的5个酒店，以及去的路线，路线规划生成文档保存到 D:\Chapter 的一个 md 文件");
// await runAgentWithTools("北京南站附近的酒店，最近的 3 个酒店，拿到酒店图片，打开浏览器，展示每个酒店的图片，每个 tab 一个 url 展示，并且在把那个页面标题改为酒店名");

// 当前用例：查询用户 001 的信息，并把结果保存到指定 md 文件
await runAgentWithTools("查询用户001的信息，然后把结果保存到 D:\\Chapter\\user_001.md 文件中");

// 注释掉 close：有些连接（如 HTTP）可能不需要显式关闭，保持进程存活便于调试
// await mcpClient.close();
