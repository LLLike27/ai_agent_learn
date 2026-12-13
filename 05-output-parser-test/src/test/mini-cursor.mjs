/**
 * 文件：test/mini-cursor.mjs
 * 演示：一个"迷你 Agent"循环（类似 Cursor），组合了：
 *   - 绑定多个工具（bindTools）：模型可按需调用 read_file / write_file / execute_command / list_directory
 *   - 流式接收 + 增量解析：用 JsonOutputToolsParser 把流式 partial JSON 边收边解析，实时打印
 *   - 记忆循环：把 AI 回复、工具结果存入 InMemoryChatMessageHistory，不断迭代直到任务完成
 */
import 'dotenv/config'; // 加载 .env 环境变量
import { ChatOpenAI } from '@langchain/openai'; // LangChain 大模型客户端
import { HumanMessage, SystemMessage, ToolMessage } from '@langchain/core/messages'; // LangChain 消息类型：人/系统/工具结果
import { InMemoryChatMessageHistory } from '@langchain/core/chat_history'; // 内存版消息历史：保存多轮对话上下文
import { JsonOutputToolsParser } from '@langchain/core/output_parsers/openai_tools'; // 工具调用的 JSON 增量解析器（支持 partial JSON）
import { executeCommandTool, listDirectoryTool, readFileTool, writeFileTool, deleteFileTool, renameFileTool } from './all-tools.mjs'; // 引入自定义工具
import chalk from 'chalk'; // 终端彩色文字库

const model = new ChatOpenAI({
    modelName: process.env.OPENAI_MODEL_NAME, // 模型名称，从 .env 读取
    apiKey: process.env.OPENAI_API_KEY, // API 密钥，从 .env 读取
    temperature: 0.8, // 温度 0.8，让"写代码"类任务更有创造性
    configuration: {
        baseURL: process.env.OPENAI_BASE_URL, // 自定义接口地址
    },
});

// 收集本 Agent 可用的所有工具
const tools = [
    readFileTool,
    writeFileTool,
    executeCommandTool,
    listDirectoryTool,
    deleteFileTool,
    renameFileTool,
];

// 绑定工具到模型：模型在回复中可以请求调用这些工具（返回 tool_calls）
const modelWithTools = model.bindTools(tools);

// Agent 执行函数：反复"模型生成 -> 执行工具 -> 结果回填历史"，直到模型不再调用工具为止
async function runAgentWithTools(query, maxIterations = 30) { // maxIterations：最大循环轮数，防止死循环
    const history = new InMemoryChatMessageHistory(); // 内存消息历史，保存所有对话

    // 系统提示：给模型设定角色和工具使用规则
    await history.addMessage(new SystemMessage(`你是一个项目管理助手，使用工具完成任务。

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
- 正确示例: { command: "pnpm install", workingDirectory: "react-todo-app" }

重要规则 - write_file：
- 当写入 React 组件文件（如 App.tsx）时，如果存在对应的 CSS 文件（如 App.css），在其他 import 语句后加上这个 css 的导入
`));

    await history.addMessage(new HumanMessage(query)); // 追加用户的提问

    for (let i = 0; i < maxIterations; i++) { // 开始 Agent 迭代循环
        console.log(chalk.bgGreen(`⏳ 正在等待 AI 思考...`));

        // 获取当前消息历史（每次都要把完整历史传给模型，因为 API 是无状态的）
        const messages = await history.getMessages();

        const rawStream = await modelWithTools.stream(messages); // 流式调用模型

        // 准备一个空的容器来拼接完整的 AIMessage（把零散的 chunk 拼成完整消息）
        let fullAIMessage = null;

        // 准备一个 tool_call_chunks 的 JSON 增量解析器（partial JSON 解析）
        const toolParser = new JsonOutputToolsParser();

        // 记录每个工具调用已打印的长度（用 id 或 filePath 作为 key），实现"只打印新增内容"
        const printedLengths = new Map();

        console.log(chalk.bgBlue(`\n🚀 Agent 开始思考并生成流...\n`));

        for await (const chunk of rawStream) {
            // 这里的 chunk 是 AIMessageChunk，把它拼接起来（concat 累积）
            fullAIMessage = fullAIMessage ? fullAIMessage.concat(chunk) : chunk;

            let parsedTools = null;
            try {
                // 尝试把"当前已拼接的消息"增量解析成工具调用
                parsedTools = await toolParser.parseResult([{ message: fullAIMessage }]);
            } catch (e) {
                // 解析失败说明 JSON 还不完整，忽略错误继续累积
            }

            if (parsedTools && parsedTools.length > 0) { // 已能解析出工具调用
                for (const toolCall of parsedTools) {
                    if (toolCall.type === 'write_file' && toolCall.args?.content) { // 对 write_file 做流式预览
                        const toolCallId = toolCall.id || toolCall.args.filePath || 'default'; // 工具调用标识
                        const currentContent = String(toolCall.args.content); // 当前已生成的文件内容
                        const previousLength = printedLengths.get(toolCallId); // 上次打印过的长度

                        if (previousLength === undefined) { // 第一次看到这个工具调用
                            printedLengths.set(toolCallId, 0);
                            console.log(
                                chalk.bgBlue(
                                    `\n[工具调用] write_file("${toolCall.args.filePath}") - 开始写入（流式预览）\n`,
                                ),
                            );
                        }

                        if (currentContent.length > previousLength) { // 有新增内容
                            const newContent = currentContent.slice(previousLength); // 只取新增部分
                            process.stdout.write(newContent); // 实时打印新增内容
                            printedLengths.set(toolCallId, currentContent.length); // 更新已打印长度
                        }
                    }
                }
            } else {
                // 当前还没有解析出工具调用时，如果有文本内容就直接输出
                if (chunk.content) {
                    process.stdout.write(
                        typeof chunk.content === 'string' // 文本可能是字符串或块数组，统一输出
                            ? chunk.content
                            : JSON.stringify(chunk.content),
                    );
                }
            }
        }

        // 此时 fullAIMessage 已经完美还原，直接存入 history（含可能的 tool_calls）
        await history.addMessage(fullAIMessage);
        console.log(chalk.green('\n✅ 消息已完整存入历史'));

        // 检查是否有工具调用：没有则说明 AI 已直接给出最终答案
        if (!fullAIMessage.tool_calls || fullAIMessage.tool_calls.length === 0) {
            console.log(`\n✨ AI 最终回复:\n${fullAIMessage.content}\n`);
            return fullAIMessage.content; // 返回最终回答
        }

        // 执行工具调用：逐个执行模型请求的工具
        for (const toolCall of fullAIMessage.tool_calls) {
            const foundTool = tools.find((t) => t.name === toolCall.name); // 按名字找到对应工具
            if (foundTool) {
                const toolResult = await foundTool.invoke(toolCall.args); // 调用工具，传入参数
                await history.addMessage( // 把工具执行结果作为 ToolMessage 回填历史
                    new ToolMessage({
                        content: toolResult,
                        tool_call_id: toolCall.id, // 与工具调用 id 关联
                    }),
                );
            }
        }
    }

    // 超过最大迭代次数：返回历史里最后一条消息作为兜底
    const finalMessages = await history.getMessages();
    return finalMessages[finalMessages.length - 1].content;
}

// 任务描述：让 Agent 自主创建一个功能完整的 React TodoList 应用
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

去掉 main.tsx 里的 index.css 导入

之后在 react-todo-app 项目中：
1. 使用 pnpm install 安装依赖
2. 使用 pnpm run dev 启动服务器
`;

try { // 运行 Agent，让它完成上面的任务
    await runAgentWithTools(case1);
} catch (error) { // 捕获并打印错误
    console.error(`\n❌ 错误: ${error.message}\n`);
}

