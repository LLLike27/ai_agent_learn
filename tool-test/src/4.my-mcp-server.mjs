// ============================================
// 自定义 MCP Server 示例
// 演示使用 MCP（Model Context Protocol）官方 SDK 搭建一个本地工具服务器
// 提供 1 个工具（查询用户）+ 1 个资源（使用指南文档）
// 通过标准输入/输出（stdio）与 MCP 客户端（如 Cursor、LangChain）通信
// ============================================

// McpServer：MCP SDK 的服务器核心类，用于注册工具和资源
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
// StdioServerTransport：基于标准输入输出的传输层，接收 MCP 客户端的请求
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
// Zod：定义工具输入参数的 schema（校验和描述参数）
import { z } from 'zod';

// 模拟的内存数据库：存储用户信息
const database = {
  users: {
    '001': { id: '001', name: '张三', email: 'zhangsan@example.com', role: 'admin' },
    '002': { id: '002', name: '李四', email: 'lisi@example.com', role: 'user' },
    '003': { id: '003', name: '王五', email: 'wangwu@example.com', role: 'user' },
  }
};

// 创建 MCP 服务器实例，name 和 version 标识该服务器
const server = new McpServer({
  name: 'my-mcp-server',
  version: '1.0.0',
});


// 注册工具：查询用户信息
// registerTool() 三个参数：工具名、工具描述+参数schema、执行函数
server.registerTool('query_user', {
  description: '查询数据库中的用户信息。输入用户 ID，返回该用户的详细信息（姓名、邮箱、角色）。',
  inputSchema: {
    userId: z.string().describe('用户 ID，例如: 001, 002, 003'),
  },
}, async ({ userId }) => {
  // 从"数据库"按 ID 查找用户
  const user = database.users[userId];

  // 未找到时返回错误提示（content 为 MCP 协议规定的文本内容格式）
  if (!user) {
    return {
      content: [
        {
          type: 'text',
          text: `用户 ID ${userId} 不存在。可用的 ID: 001, 002, 003`,
        },
      ],
    };
  }

  // 返回用户信息给 MCP 客户端
  return {
    content: [
      {
        type: 'text',
        text: `用户信息：\n- ID: ${user.id}\n- 姓名: ${user.name}\n- 邮箱: ${user.email}\n- 角色: ${user.role}`,
      },
    ],
  };
});


// 注册资源（Resource）：MCP 中的"文档/数据"，客户端可主动读取
// registerResource() 参数：资源名称、URI、元数据、读取回调函数
server.registerResource('使用指南', 'docs://guide', {
  description: 'MCP Server 使用文档',
  mimeType: 'text/plain', // 资源内容类型
}, async () => {
  // 返回文档内容（contents 数组是 MCP 协议规定的资源读取返回格式）
  return {
    contents: [
      {
        uri: 'docs://guide',
        mimeType: 'text/plain',
        text: `MCP Server 使用指南

功能：提供用户查询等工具。

使用：在 Cursor 等 MCP Client 中通过自然语言对话，Cursor 会自动调用相应工具。`,
      },
    ],
  };
});


// 创建 stdio 传输层，与 MCP 客户端进行标准输入输出通信
const transport = new StdioServerTransport();
// connect()：让服务器挂载到该传输层上，开始监听客户端的工具/资源调用请求
await server.connect(transport);

// model context protocol 模型上下文协议 MCP 是一种标准化的模型与工具交互协议，允许模型（LLM）调用外部工具和资源。