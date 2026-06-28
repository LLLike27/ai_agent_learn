import { spawn } from 'node:child_process';

const isWin = process.platform === 'win32';

// Windows 下使用换行符，Unix 下使用 echo -e
const command = isWin
  ? 'Write-Host "n" -NoNewline; Write-Host "n" -NoNewline; pnpm create vite react-todo-app --template react-ts'
  : 'echo -e "n\\nn" | pnpm create vite react-todo-app --template react-ts';

const cwd = process.cwd();

// shell: true 让 shell 解释管道等语法
const child = spawn(command, [], {
  cwd,
  stdio: 'inherit',
  shell: isWin ? 'powershell.exe' : '/bin/bash',
});

child.on('error', (error) => {
  console.error(`[node-exec] 启动错误: ${error.message}`);
  process.exit(1);
});

child.on('close', (code) => {
  if (code !== 0) {
    console.error(`[node-exec] 进程退出，错误码: ${code}`);
  }
  process.exit(code || 0);
});

