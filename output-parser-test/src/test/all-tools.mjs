/**
 * 文件：test/all-tools.mjs
 * 演示：定义四个实用工具（读取文件、写入文件、执行命令、列出目录），供 Agent 使用。
 * 思路：使用 LangChain 的 tool() 包装函数，把异步操作声明为"工具"，
 *       每个工具包含 name、description、schema（zod 定义入参）和实际执行逻辑。
 * 注意：此文件不直接执行，而是被其他 Agent 文件 import 引用。
 */
import { tool } from '@langchain/core/tools'; // LangChain 的工具定义函数：把函数包装成"模型可调用"的工具
import fs from 'node:fs/promises'; // Node.js 文件系统（Promise 版）
import path from 'node:path'; // 路径处理工具
import { spawn } from 'node:child_process'; // 子进程：用来执行系统命令
import { z } from 'zod'; // 数据校验库，用于声明工具入参结构

// 1. 读取文件工具
const readFileTool = tool(
  async ({ filePath }) => {
    try {
      const content = await fs.readFile(filePath, 'utf-8'); // 以 UTF-8 读取文件
      console.log(`  [工具调用] read_file("${filePath}") - 成功读取 ${content.length} 字节`);
      return `文件内容:\n${content}`;
    } catch (error) {
      console.log(`  [工具调用] read_file("${filePath}") - 错误: ${error.message}`);
      return `读取文件失败: ${error.message}`;
    }
  },
  {
    name: 'read_file', // 工具名称（模型通过这个名字来调用）
    description: '读取指定路径的文件内容', // 工具描述（模型据此判断何时调用）
    schema: z.object({ // 入参结构：模型会填充这些字段
      filePath: z.string().describe('文件路径'),
    }),
  }
);

// 2. 写入文件工具
const writeFileTool = tool(
  async ({ filePath, content }) => {
    try {
      const dir = path.dirname(filePath); // 获取父目录路径
      await fs.mkdir(dir, { recursive: true }); // 自动创建缺失的目录
      await fs.writeFile(filePath, content, 'utf-8'); // 写入文件
      console.log(`  [工具调用] write_file("${filePath}") - 成功写入 ${content.length} 字节`);
      return `文件写入成功: ${filePath}`;
    } catch (error) {
      console.log(`  [工具调用] write_file("${filePath}") - 错误: ${error.message}`);
      return `写入文件失败: ${error.message}`;
    }
  },
  {
    name: 'write_file',
    description: '向指定路径写入文件内容，自动创建目录',
    schema: z.object({
      filePath: z.string().describe('文件路径'),
      content: z.string().describe('要写入的文件内容'),
    }),
  }
);

// 3. 执行命令工具（带实时输出）
// echo 在 windows 可能不支持，可以设置 shell: 'powershell.exe'
const executeCommandTool = tool(
  async ({ command, workingDirectory }) => {
    const cwd = workingDirectory || process.cwd(); // 使用指定工作目录或当前目录
    console.log(`  [工具调用] execute_command("${command}")${workingDirectory ? ` - 工作目录: ${workingDirectory}` : ''}`);

    return new Promise((resolve, reject) => {
      // 解析命令和参数
      const [cmd, ...args] = command.split(' '); // 按空格拆成命令和参数

      const child = spawn(cmd, args, {
        cwd, // 指定工作目录
        stdio: 'inherit', // 实时输出到控制台
        shell: true // 使用系统 shell（Windows 下需要）
      });

      let errorMsg = '';

      child.on('error', (error) => {
        errorMsg = error.message;
      });

      child.on('close', (code) => {
        if (code === 0) { // 正常退出
          console.log(`  [工具调用] execute_command("${command}") - 执行成功`);
          const cwdInfo = workingDirectory
            ? `\n\n重要提示：命令在目录 "${workingDirectory}" 中执行成功。如果需要在这个项目目录中继续执行命令，请使用 workingDirectory: "${workingDirectory}" 参数，不要使用 cd 命令。`
            : '';
          resolve(`命令执行成功: ${command}${cwdInfo}`);
        } else { // 非正常退出
          console.log(`  [工具调用] execute_command("${command}") - 执行失败，退出码: ${code}`);
          resolve(`命令执行失败，退出码: ${code}${errorMsg ? '\n错误: ' + errorMsg : ''}`);
        }
      });
    });
  },
  {
    name: 'execute_command',
    description: '执行系统命令，支持指定工作目录，实时显示输出',
    schema: z.object({
      command: z.string().describe('要执行的命令'),
      workingDirectory: z.string().optional().describe('工作目录（推荐指定）'),
    }),
  }
);

// 4. 列出目录内容工具
const listDirectoryTool = tool(
  async ({ directoryPath }) => {
    try {
      const files = await fs.readdir(directoryPath); // 读取目录下的所有项目
      console.log(`  [工具调用] list_directory("${directoryPath}") - 找到 ${files.length} 个项目`);
      return `目录内容:\n${files.map(f => `- ${f}`).join('\n')}`;
    } catch (error) {
      console.log(`  [工具调用] list_directory("${directoryPath}") - 错误: ${error.message}`);
      return `列出目录失败: ${error.message}`;
    }
  },
  {
    name: 'list_directory',
    description: '列出指定目录下的所有文件和文件夹',
    schema: z.object({
      directoryPath: z.string().describe('目录路径'),
    }),
  }
);

// 导出四个工具，供其他文件（如 mini-cursor.mjs）导入使用
export { readFileTool, writeFileTool, executeCommandTool, listDirectoryTool };

