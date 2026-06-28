# ai_agent_learn

AI Agent 学习项目 - 使用 LangChain + MCP + Anthropic API

## 学习课程

本项目是基于以下课程的学习实践：

📚 **AI Agent 完整学习课程** - 由 [QuarkGluonPlasma](https://github.com/QuarkGluonPlasma) 提供

- **源码仓库**: [ai-agent-course-code](https://github.com/QuarkGluonPlasma/ai-agent-course-code)
- **课程内容**:
  - LangChain 框架详解
  - AI Agent 设计与实现
  - Model Context Protocol (MCP) 应用
  - 多种 LLM 提供商集成
  - 实战项目开发

强烈推荐学习这个课程，获取完整的知识体系和最佳实践！

## 项目结构

```
.
├── tool-test/                 # 工具测试目录
│   ├── src/                   # 源代码
│   │   ├── all-tools.mjs      # LangChain 工具定义
│   │   ├── hello-langchain.mjs # OpenAI 简单示例
│   │   ├── mini-cursor.mjs     # Anthropic Agent 示例
│   │   ├── tool-file-read.mjs # 文件读取工具示例
│   │   ├── my-mcp-server.mjs   # 本地 MCP Server
│   │   ├── mcp-test.mjs        # MCP 测试脚本
│   │   ├── langchain-mcp-test.mjs # LangChain MCP 适配器测试
│   │   └── test-anthropic.mjs  # Anthropic 配置测试
│   ├── .env                    # 环境变量配置
│   ├── package.json            # 项目依赖
│   └── react-todo-app/         # React TodoList 应用
└── README.md                   # 本文件
```

## 环境配置

### 1. OpenAI 配置
```bash
OPENAI_API_KEY='your-api-key'
OPENAI_BASE_URL='https://dashscope.aliyuncs.com/compatible-mode/v1'
OPENAI_MODEL_NAME='qwen-plus'
```

### 2. Anthropic 配置
```bash
ANTHROPIC_API_KEY='your-api-key'
ANTHROPIC_BASE_URL='https://api.anthropic.com'
ANTHROPIC_MODEL='claude-haiku-4-5-20251001'
```

## 快速开始

### 安装依赖
```bash
cd tool-test
pnpm install
```

### 运行示例

#### 1. OpenAI 简单测试
```bash
node src/hello-langchain.mjs
```

#### 2. Anthropic Agent 测试
```bash
node src/mini-cursor.mjs
```

#### 3. MCP 集成测试
```bash
node src/mcp-test.mjs
```

#### 4. Anthropic 配置验证
```bash
node src/test-anthropic.mjs
```

## 主要特性

- ✅ 支持 OpenAI 和 Anthropic 两种 LLM
- ✅ LangChain 工具系统集成
- ✅ Model Context Protocol (MCP) 支持
- ✅ 本地 MCP Server 示例
- ✅ 文件系统操作工具
- ✅ 命令执行工具
- ✅ 目录列表工具
- ✅ 完整的错误处理和重试机制
- ✅ 工具调用延时控制（避免 API 限流）

## 注意事项

1. **环境变量**：在 `tool-test/.env` 文件中配置 API 密钥
2. **高德地图 API**：如果使用高德地图工具，需要配置 `AMAP_MAPS_API_KEY`
3. **工具调用延迟**：脚本会在每次工具调用前等待 1 秒，以防止 API 限流
4. **文件系统权限**：MCP 文件系统服务器仅允许访问 `D:\Chapter` 目录

## 技术栈

- **Runtime**: Node.js 22.x
- **LLM Framework**: LangChain
- **LLM Providers**: OpenAI (via Alibaba DashScope), Anthropic
- **Protocol**: Model Context Protocol (MCP)
- **Package Manager**: pnpm
- **UI Framework**: React + TypeScript (TodoList 应用)

## Git 提交规范

使用 Conventional Commits 规范：
- `feat`: 新功能
- `fix`: 修复 bug
- `docs`: 文档变更
- `style`: 代码格式
- `refactor`: 代码重构
- `perf`: 性能优化
- `test`: 测试相关
- `chore`: 其他变更

## 许可证

ISC
