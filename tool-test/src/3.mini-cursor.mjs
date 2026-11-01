// ============================================
// 简易版 Cursor：LangChain Agent 实战示例
// 组合 4 个工具，让 LLM 自主创建并完善一个 React Todo 应用
// 演示 Agent 循环：LLM 反复调用工具直到完成任务（maxIterations 限制轮数）
// ============================================

// 导入环境变量配置（.env）
import 'dotenv/config';
// ChatAnthropic：LangChain 的 Anthropic（Claude）模型封装（当前未启用）
// import { ChatAnthropic } from '@langchain/anthropic';
// ChatOpenAI：LangChain 的 OpenAI 兼容模型封装（实际使用）
import { ChatOpenAI } from '@langchain/openai';
// 消息类型：系统提示、用户消息、工具结果
import { HumanMessage, SystemMessage, ToolMessage } from '@langchain/core/messages';
// 复用 3.2all-tools.mjs 中封装的 4 个工具
import { executeCommandTool, listDirectoryTool, readFileTool, writeFileTool, deleteFileTool, renameFileTool } from './3.2all-tools.mjs';
// chalk：终端彩色输出库，让日志更醒目
import chalk from 'chalk';

// 备用模型：Anthropic Claude（通过 ANTHROPIC_* 环境变量配置，当前被注释，可切换使用）
// const model = new ChatAnthropic({
//     model: process.env.ANTHROPIC_MODEL || "",
//     apiKey: process.env.ANTHROPIC_API_KEY,
//     temperature: 0,
//     configuration: {
//         baseURL: process.env.ANTHROPIC_BASE_URL,
//     },
// });

// 实际使用的模型：OpenAI 兼容接口（对接通义千问等）
const model = new ChatOpenAI({
    modelName: process.env.OPENAI_MODEL_NAME,
    apiKey: process.env.OPENAI_API_KEY,
    temperature: 0, // 0 = 输出最确定
    configuration: {
        baseURL: process.env.OPENAI_BASE_URL,
    },
});


// 注册给 LLM 使用的全部工具
const tools = [
    readFileTool,       // 读取文件
    writeFileTool,      // 写入文件
    executeCommandTool, // 执行系统命令
    listDirectoryTool,  // 列出目录
    deleteFileTool,     // 删除文件
    renameFileTool,     // 重命名文件
];

// 绑定工具到模型：告诉 LLM 有哪些工具可用
const modelWithTools = model.bindTools(tools);

// Agent 执行函数：query 为用户需求，maxIterations 为最大工具调用轮数
async function runAgentWithTools(query, maxIterations = 30) {
    // 构造系统提示（人设 + 规则）和用户问题
    const messages = [
        new SystemMessage(`你是一个项目管理助手，使用工具完成任务。

当前工作目录: ${process.cwd()}

工具：
1. read_file: 读取文件
2. write_file: 写入文件
3. execute_command: 执行命令（支持 workingDirectory 参数）
4. list_directory: 列出目录
5. delete_file: 删除文件
6. rename_file: 重命名文件
重要规则 - execute_command：
- workingDirectory 参数会自动切换到指定目录
- 当使用 workingDirectory 时，绝对不要在 command 中使用 cd
- 错误示例: { command: "cd react-todo-app && pnpm install", workingDirectory: "react-todo-app" }
这是错误的！因为 workingDirectory 已经在 react-todo-app 目录了，再 cd react-todo-app 会找不到目录
- 正确示例: { command: "pnpm install", workingDirectory: "react-todo-app" }
这样就对了！workingDirectory 已经切换到 react-todo-app，直接执行命令即可

重要规则 - write_file：
- 当写入 React 组件文件（如 App.tsx）时，如果存在对应的 CSS 文件（如 App.css），在其他 import 语句后加上这个 css 的导入
`),
        new HumanMessage(query) // 用户的需求
    ];

    // Agent 循环：最多迭代 maxIterations 轮
    for (let i = 0; i < maxIterations; i++) {
        console.log(chalk.bgGreen(`⏳ 正在等待 AI 思考...`));
        // 调用模型（LLM 可能返回文本或工具调用请求）
        const response = await modelWithTools.invoke(messages);
        messages.push(response); // 响应加入历史

        // 检查是否有工具调用：没有则说明任务完成，返回最终回答
        if (!response.tool_calls || response.tool_calls.length === 0) {
            console.log(`\n✨ AI 最终回复:\n${response.content}\n`);
            return response.content;
        }


        // 执行工具调用：逐个执行 LLM 请求的工具
        for (const toolCall of response.tool_calls) {
            // 根据工具名找到对应工具
            const foundTool = tools.find(t => t.name === toolCall.name);
            if (foundTool) {
                // foundTool.invoke() 执行工具，返回结果
                const toolResult = await foundTool.invoke(toolCall.args);
                // 用 ToolMessage 把结果回传给 LLM，tool_call_id 关联到原调用
                messages.push(new ToolMessage({
                    content: toolResult,
                    tool_call_id: toolCall.id,
                }));
            }
        }
    }

    // 超过最大轮数仍未完成时，返回最后一条消息内容
    return messages[messages.length - 1].content;
}

// echo 在 windows 可能不支持，可以去掉 echo 试试，不一定需要用户选择，或者换成 windows 的命令写法
// 任务用例：让 Agent 创建一个功能完整的 React TodoList 应用
const case1 = `创建一个功能丰富的 React TodoList 应用：

1. 创建项目：echo -e "n\nn" | pnpm create vite react-todo-app --template react-ts
2. 修改 src/App.tsx，实现完整功能的 TodoList：
 - 添加、删除、编辑、标记完成
 - 分类筛选（全部/进行中/已完成）
 - 统计信息显示
 - localStorage 数据持久化
3. 添加复杂样式：
 - 渐变背景（蓝到紫）
 - 卡片阴影、圆角
 - 悬停效果
4. 添加动画：
 - 添加/删除时的过渡动画
 - 使用 CSS transitions
5. 列出目录确认
6.如果有重名文件，使用 rename_file 工具重命名
7.生成之后把之前的重名文件删除，使用 delete_file 工具删除

注意：使用 pnpm，功能要完整，样式要美观，要有动画效果

之后在 react-todo-app 项目中：
1. 使用 pnpm install 安装依赖
2. 使用 pnpm run dev 启动服务器
`;

// 启动 Agent，异常时打印错误
try {
    await runAgentWithTools(case1);
} catch (error) {
    console.error(`\n❌ 错误: ${error.message}\n`);
}
