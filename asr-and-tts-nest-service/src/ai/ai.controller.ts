/**
 * ============================================================
 * AI 对话控制器（ai.controller.ts）
 * ============================================================
 *
 * 【这个文件是干嘛的？】
 * 暴露 SSE 流式对话接口，同时是"双通道联动"的发起者：
 *
 *   GET /ai/chat/stream?query=xxx&ttsSessionId=yyy
 *
 *   有 ttsSessionId → 文本流给浏览器的的同时，
 *                     事件流发给 TtsRelayService 做语音合成
 *   没带          → 纯文字对话（普通 SSE），不触发 TTS
 *
 * 【一次语音提问的完整时序】
 *   1. 前端已先连好 /speech/tts/ws 拿到 sessionId
 *   2. 请求本接口（带 query + ttsSessionId）
 *   3. 这里 emit 'start' 事件 → TTS 侧开始准备腾讯云连接
 *   4. AiService 每产出一个 chunk：
 *        a. yield 给 SSE（页面显示文字）
 *        b. emit 'chunk' 事件（TTS 侧合成音频，从 WS 推回）
 *   5. 结束时 emit 'end' 事件 → TTS 侧通知腾讯云收尾
 *
 * 【学习要点：SSE 返回 Observable】
 * @Sse 装饰器要求返回 Observable<MessageEvent>。
 * from(异步生成器) 把 AiService 的 async generator 流转成
 * Observable，map 把每个 chunk 包成 { data: chunk } 消息格式。
 */

import { Controller, Get, Query, Sse } from '@nestjs/common';
import { from, map, Observable } from 'rxjs';
import { AiService } from './ai.service.js';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { AI_TTS_STREAM_EVENT, type AiTtsStreamEvent } from '../common/stream-events.js';

@Controller('ai')
export class AiController {
    constructor(
        private readonly aiService: AiService,
        // 事件总线：向 TtsRelayService 发事件的"邮局"
        private readonly eventEmitter: EventEmitter2,
    ) { }

    @Sse('chat/stream')
    chatStream(
        @Query('query') query: string,
        // 可选：带了才会触发 TTS 语音合成链路
        @Query('ttsSessionId') ttsSessionId?: string,
        // 可选：带了才会启用对话记忆（按它存/读历史）
        @Query('conversationId') conversationId?: string,
    ): Observable<{ data: string }> {
        const sessionId = ttsSessionId?.trim();
        const conversation = conversationId?.trim();
        if (sessionId) {
            // 通知 TTS 侧："这场对话要开始了，先去握手腾讯云"
            // （此时 AiService 还没开始生成，TTS 侧来得及建连接）
            const startEvent: AiTtsStreamEvent = { type: 'start', sessionId, query };
            this.eventEmitter.emit(AI_TTS_STREAM_EVENT, startEvent);
        }

        // from(asyncGenerator)：把异步生成器转成 Observable 流。
        // 每当生成器 yield 一个 chunk，这里就向浏览器推一条
        // SSE 消息（data: chunk\n\n）
        return from(this.aiService.streamChain(query, sessionId, conversation)).pipe(
            map((chunk) => ({ data: chunk })),
        );
    }
}
