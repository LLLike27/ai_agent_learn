// ============================================
// 常用工具集合
// 封装 6 个 LLM 可调用的工具：读文件、写文件、执行命令、列出目录、删除文件、重命名文件
// 导出给其他模块（如 3.mini-cursor.mjs）的 Agent 使用
// ============================================

// tool()：LangChain 工具定义函数，把普通函数包装成 LLM 可调用的工具
import { tool } from '@langchain/core/tools';
// Node.js 异步文件系统 API（fs/promises）
import fs from 'node:fs/promises';
// Node.js 路径处理工具（拼目录、取文件名等）
import path from 'node:path';
// spawn：Node.js 子进程 API，用于执行系统命令
import { spawn } from 'node:child_process';
// Zod：定义工具输入参数的 schema（类型与描述）
import { z } from 'zod';

// 1. 读取文件工具
const readFileTool = tool(
  async ({ filePath }) => {
    try {
      // fs.readFile() 读取文件内容，'utf-8' 指定文本编码
      const content = await fs.readFile(filePath, 'utf-8');
      console.log(`  [工具调用] read_file("${filePath}") - 成功读取 ${content.length} 字节`);
      // 返回文件内容字符串给 LLM
      return `文件内容:\n${content}`;
    } catch (error) {
      // 出错时返回错误信息，让 LLM 能向用户说明
      console.log(`  [工具调用] read_file("${filePath}") - 错误: ${error.message}`);
      return `读取文件失败: ${error.message}`;
    }
  },
  {
    name: 'read_file', // 工具名称，LLM 通过它调用
    description: '读取指定路径的文件内容',
    schema: z.object({
      filePath: z.string().describe('文件路径'), // 必填参数：文件路径
    }),
  }
);

// 2. 写入文件工具
const writeFileTool = tool(
  async ({ filePath, content }) => {
    try {
      // path.dirname() 取文件所在目录，fs.mkdir 自动创建不存在的目录
      const dir = path.dirname(filePath);
      await fs.mkdir(dir, { recursive: true });
      // fs.writeFile() 写入文件内容
      await fs.writeFile(filePath, content, 'utf-8');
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

// 3. 删除文件工具
const deleteFileTool = tool(
  async ({ filePath }) => {
    try {
      await fs.unlink(filePath);
      console.log(`  [工具调用] delete_file("${filePath}") - 成功删除文件`);
      return `文件删除成功: ${filePath}`;
    } catch (error) {
      console.log(`  [工具调用] delete_file("${filePath}") - 错误: ${error.message}`);
      return `删除文件失败: ${error.message}`;
    }
  },
  {
    name: 'delete_file',
    description: '删除指定路径的文件',
    schema: z.object({
      filePath: z.string().describe('文件路径'),
    }),
  }
);

// 4. 重命名文件工具
const renameFileTool = tool(
  async ({ oldFilePath, newFilePath }) => {
    try {
      await fs.rename(oldFilePath, newFilePath);
      console.log(`  [工具调用] rename_file("${oldFilePath}", "${newFilePath}") - 成功重命名文件`);
      return `文件重命名成功: ${oldFilePath} -> ${newFilePath}`;
    }
    catch (error) {
      console.log(`  [工具调用] rename_file("${oldFilePath}", "${newFilePath}") - 错误: ${error.message}`);
      return `重命名文件失败: ${error.message}`;
    }
  },
  {
    name: 'rename_file',
    description: '重命名指定路径的文件',
    schema: z.object({
      oldFilePath: z.string().describe('原文件路径'),
      newFilePath: z.string().describe('新文件路径'),
    }),
  }
)
// 5. 执行命令工具（带实时输出）
// echo 在 windows 可能不支持，可以设置 shell: 'powershell.exe'
const executeCommandTool = tool(
  async ({ command, workingDirectory }) => {
    // 未指定工作目录时默认使用当前进程目录
    const cwd = workingDirectory || process.cwd();
    console.log(`  [工具调用] execute_command("${command}")${workingDirectory ? ` - 工作目录: ${workingDirectory}` : ''}`);

    // 返回一个 Promise，命令结束时 resolve
    return new Promise((resolve, reject) => {
      // 解析命令和参数：按空格拆分，第一段是程序名，其余是参数
      const [cmd, ...args] = command.split(' ');

      // spawn 启动子进程执行命令
      const child = spawn(cmd, args, {
        cwd, // 子进程工作目录
        stdio: 'inherit', // 实时输出到控制台
        shell: true, // 交给系统 shell 执行（支持管道、重定向等语法）
      });

      let errorMsg = '';

      // 'error' 事件：命令启动失败（找不到程序等）
      child.on('error', (error) => {
        errorMsg = error.message;
      });

      // 'close' 事件：命令执行结束，code 为退出码（0 = 成功）
      child.on('close', (code) => {
        if (code === 0) {
          console.log(`  [工具调用] execute_command("${command}") - 执行成功`);
          // 提示 LLM 后续命令应使用 workingDirectory 而非 cd，避免在已切换的目录里再 cd
          const cwdInfo = workingDirectory
            ? `\n\n重要提示：命令在目录 "${workingDirectory}" 中执行成功。如果需要在这个项目目录中继续执行命令，请使用 workingDirectory: "${workingDirectory}" 参数，不要使用 cd 命令。`
            : '';
          resolve(`命令执行成功: ${command}${cwdInfo}`);
        } else {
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

// 6. 列出目录内容工具
const listDirectoryTool = tool(
  async ({ directoryPath }) => {
    try {
      // fs.readdir() 读取目录下的所有条目（文件/文件夹名）
      const files = await fs.readdir(directoryPath);
      console.log(`  [工具调用] list_directory("${directoryPath}") - 找到 ${files.length} 个项目`);
      // 把条目列表格式化为多行文本返回给 LLM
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

// 导出 6 个工具，供外部模块（Agent 脚本）使用
export { readFileTool, writeFileTool, executeCommandTool, listDirectoryTool, deleteFileTool, renameFileTool };
