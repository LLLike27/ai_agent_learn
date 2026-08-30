// ============================================
// Node 执行子进程示例
// 演示用 node:child_process 的 spawn() 启动一个外部命令（创建 Vite React 项目）
// ============================================

// spawn：Node.js 内置的"派生子进程"API，用于执行外部命令并与之交互
import { spawn } from 'node:child_process';

// 判断当前运行平台是否为 Windows
const isWin = process.platform === 'win32';

// Windows 下使用换行符，Unix 下使用 echo -e
// 目的：向 pnpm create vite 的交互式提示连续发送两次回车（确认项目名/模板）
const command = isWin
  ? 'Write-Host "n" -NoNewline; Write-Host "n" -NoNewline; pnpm create vite react-todo-app --template react-ts'
  : 'echo -e "n\\nn" | pnpm create vite react-todo-app --template react-ts';

// 子进程的工作目录：当前进程所在目录
const cwd = process.cwd();

// shell: true 让 shell 解释管道等语法
const child = spawn(command, [], {
  cwd, // 子进程工作目录
  stdio: 'inherit', // 子进程的输入输出直接复用父进程的控制台，实现实时显示
  shell: isWin ? 'powershell.exe' : '/bin/bash', // 指定用于解释命令的 shell
});

// child 'error' 事件：命令无法启动（如找不到程序）时触发
child.on('error', (error) => {
  console.error(`[node-exec] 启动错误: ${error.message}`);
  process.exit(1); // 以错误码 1 退出进程
});

// child 'close' 事件：子进程结束后触发，code 为退出码（0 表示成功）
child.on('close', (code) => {
  if (code !== 0) {
    console.error(`[node-exec] 进程退出，错误码: ${code}`);
  }
  process.exit(code || 0); // 用子进程的退出码作为本进程的退出码
});
