/**
 * ============================================================
 * AI 对话控制器（ai.controller.ts）
 * ============================================================
 *
 * 【这个文件是干嘛的？】
 * 对外暴露两个 AI 对话接口：
 *   GET /ai/chat?query=xxx        —— 普通模式：等全部生成完一次性返回
 *   GET /ai/chat/stream?query=xxx —— SSE 流式模式：边生成边推送
 *
 * 【学习要点 1：SSE（Server-Sent Events）】
 * SSE 是服务器向浏览器"单向持续推消息"的 HTTP 长连接技术：
 *   - 客户端发起一个普通 GET 请求
 *   - 服务端不一次性结束响应，而是持续写入 data: xxx\n\n 格式的数据块
 *   - 前端用 EventSource（或 fetch 流式读取）逐块接收
 * ChatGPT 网页版"打字机效果"背后就是 SSE。
 * NestJS 用 @Sse() 装饰器 + 返回 RxJS Observable 实现。
 *
 * 【学习要点 2：async 异步生成器 → Observable】
 * AiService.runChainStream 是 async 生成器（AsyncIterable），
 * RxJS 的 from() 把它转成 Observable，每产出一块就推给前端，
 * map() 把字符串包装成 SSE 要求的 { data: ... } 消息格式。
 */

import {
  Controller,
  Get,
  Inject,
  MessageEvent,
  Query,
  Sse,
} from '@nestjs/common';
import { AiService } from './ai.service.js';
import { Observable, from } from 'rxjs';
import { map } from 'rxjs/operators';

// 路由前缀：下面的接口都以 /ai 开头
@Controller('ai')
export class AiController {
  constructor(private readonly aiService: AiService) { }

  /**
   * 普通对话接口（非流式）
   * 请求示例：GET /ai/chat?query=帮我查一下用户001的信息
   * 会等 Agent 跑完全部循环（可能包含多次工具调用）后一次性返回
   */
  @Get('chat')
  async chat(@Query('query') query: string) {
    // @Query('query') 取 URL 中 ?query= 后面的参数
    const answer = await this.aiService.runChain(query);
    // 包装成 { answer: "..." } JSON 返回
    return { answer };
  }

  /**
   * 流式对话接口（SSE）
   * 请求示例：GET /ai/chat/stream?query=讲个笑话
   * 返回类型必须是 Observable<MessageEvent>（NestJS SSE 约定）
   */
  @Sse('chat/stream')
  chatStream(@Query('query') query: string): Observable<MessageEvent> {
    // runChainStream 是异步生成器，逐块 yield AI 的输出
    const stream = this.aiService.runChainStream(query);

    // from(异步可迭代对象)：每 yield 一块就触发一次下游
    return from(stream).pipe(
      // map：把字符串块包装成 SSE 消息格式 { data: chunk }
      // 每个消息最终以 "data: <chunk>\n\n" 的形式推给浏览器
      map((chunk) => ({
        data: chunk,
      })),
    );
  }
}
