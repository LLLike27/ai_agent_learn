/**
 * ============================================================
 * 应用入口（main.ts）
 * ============================================================
 *
 * 【这个文件是干嘛的？】
 * 启动 NestJS 应用，并做了一件非常规的事：
 * 在 NestJS 的原生 HTTP 服务器上挂载一个原生 ws 的
 * WebSocketServer，用于 TTS 音频流下发。
 *
 * 【本项目的双通道流式架构】（理解本 demo 的关键！）
 * AI 回答一条语音提问时，服务器同时往两个方向"流式"输出：
 *
 *   通道 1（SSE）GET /ai/chat/stream
 *     → 文本 chunk 流回浏览器，页面上打字机显示文字
 *
 *   通道 2（WebSocket）ws://.../speech/tts/ws
 *     → 文本 chunk 同时被送去腾讯云 TTS 合成，
 *       合成出的二进制音频帧从这条连接推回浏览器播放
 *
 * 两条通道通过 @nestjs/event-emitter（事件总线）桥接——
 * AiService 每产出一个 chunk 就 emit 事件，
 * TtsRelayService 监听事件并转发给腾讯云（详见各自文件）。
 *
 * 【为什么 WS 不用 NestJS 的 Gateway？】
 * @nestjs/websockets + socket.io 是更"Nest 化"的做法，
 * 但原生 ws 更轻、协议更透明（浏览器原生 WebSocket 即可连），
 * 这里是教学演示：手动把 ws 挂到 Nest 的 HTTP server 上。
 */

import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { WebSocketServer } from 'ws';
import { TtsRelayService } from './speech/tts-relay.service.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // app.get(X)：从 DI 容器里直接取服务实例（不经过构造函数注入）。
  // main.ts 不属于任何模块，没法用常规注入，只能这样手动取
  const ttsRelayService = app.get(TtsRelayService);
  // 拿到 Nest 底层的原生 Node.js HTTP server（Express 实例）
  const server = app.getHttpServer();

  // 在同一个 HTTP 端口上挂载 WebSocket 服务。
  // path: 指定只接管升级到 /speech/tts/ws 的 WS 握手，
  // 其他路径的普通 HTTP 请求不受影响
  const ttsWss = new WebSocketServer({
    server,
    path: '/speech/tts/ws',
  });

  // 每当浏览器发起 WS 连接（完成握手）时触发
  ttsWss.on('connection', (socket, request) => {
    // request.url 形如 /speech/tts/ws?sessionId=xxx
    // new URL(路径, 基准域名)：借用 URL 解析器解析查询参数
    const reqUrl = new URL(request.url ?? '', 'http://localhost');
    // 前端可以带 sessionId 重连（复用之前的会话标识），没带就生成新的
    const wantedSessionId = reqUrl.searchParams.get('sessionId') ?? undefined;
    // 把客户端 socket 登记进 TtsRelayService 的会话表
    const sessionId = ttsRelayService.registerClient(socket, wantedSessionId);

    // 客户端断开连接 → 从会话表移除（并清理腾讯云那头的连接）
    socket.on('close', () => {
      ttsRelayService.unregisterClient(sessionId);
    });
  });

  // 开启跨域（前端页面若部署在其他域名/端口下也能调用）
  app.enableCors({
    origin: '*',
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  });

  await app.listen(process.env.PORT ?? 3000);
}

// 顶层 await（ESM 支持）：确保启动失败时进程以非零码退出，
// 错误栈也会被正常打印，而不是变成 unhandled rejection
await bootstrap();

