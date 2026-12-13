/**
 * ============================================================
 * 当前时间工具（time-now-tool.service.ts）
 * ============================================================
 *
 * 【这个文件是干嘛的？】
 * 定义一个最简单的 LangChain 工具：获取服务器当前时间。
 * 它是学习 tool() 定义方式的最佳入门样例——无参数、无依赖。
 *
 * 【为什么 Agent 需要这个工具？】
 * 大模型本身不知道"现在几点"（训练数据是过去的，
 * 也无法访问运行时环境）。用户说"1分钟后提醒我"时，
 * Agent 必须先调用 time_now 拿到当前时间，才能算出
 * 定时任务要触发的具体时间点。
 *
 * 【LangChain tool() 定义三要素】（后面的工具都遵循此模式）
 *   1. 异步执行函数 —— 真正干活的地方，返回字符串/对象
 *   2. name         —— 工具名，模型靠它决定调用哪个工具
 *   3. description  —— 工具描述，模型靠它理解"什么时候该用这个工具"
 *      （描述写得越清楚，模型选择工具的准确率越高！）
 *
 * 【为什么工具定义放在 constructor 里？】
 * tool() 执行时是纯同步对象，而工具函数内部要用 this（注入的服务）。
 * 放在构造函数里执行，能保证注入完成后才创建工具实例。
 */

import { Injectable } from '@nestjs/common';
import { tool } from '@langchain/core/tools';

@Injectable()
export class TimeNowToolService {
  // readonly：工具实例创建后不允许被替换
  // 注意没写类型——LangChain 的 tool() 返回类型较复杂，demo 里省略了
  readonly tool;

  constructor() {
    // tool(执行函数, 配置对象)：LangChain 定义工具的标准方法
    this.tool = tool(
      // 执行函数：模型决定调用工具后，这段代码会被运行
      // 参数由模型按照 schema 生成（本工具无参数，所以是空函数）
      async () => {
        const now = new Date();
        // 工具的返回值会被包进 ToolMessage 发回给模型，
        // 模型阅读这个结果后继续推理。返回结构化数据（对象）
        // 也可以，LangChain 会自动序列化
        return {
          iso: now.toISOString(), // ISO 8601 标准时间字符串，如 2026-11-08T09:30:00.000Z
          timestamp: now.getTime(), // 毫秒级时间戳，方便做加减运算
        };
      },
      {
        // 工具名：模型在 tool_calls 里就是用这个名字发起调用
        name: 'time_now',
        // 工具描述：告诉模型"这是干什么的、返回什么格式"
        // 没有参数的工具可以不写 schema
        description:
          '获取当前服务器时间，返回 ISO 字符串（iso）和毫秒级时间戳（timestamp）。',
      },
    );
  }
}
