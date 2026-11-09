/**
 * ============================================================
 * TTS 中继服务（tts-relay.service.ts）★ 本项目核心 ★
 * ============================================================
 *
 * 【这个文件是干嘛的？】
 * 一个"音频流中继站"：把 AI 的文本流实时转成语音流。
 *
 *   浏览器 WS（文字指令）          腾讯云 WS（音频返回）
 *        │                              ▲
 *        │  sessionId 登记/复连          │ 二进制音频帧（原样转发）
 *        ▼                              │
 *   ┌───────────── TtsRelayService ─────────────┐
 *   │  监听 AI_TTS_STREAM_EVENT 事件总线          │
 *   │  chunk → 推给腾讯云合成 → 音频帧回传浏览器   │
 *   └───────────────────────────────────────────┘
 *
 * 【三条连接、一个会话】一次语音对话涉及：
 *   1. 浏览器 ↔ 本服务：SSE 连接（收文字）
 *   2. 浏览器 ↔ 本服务：WS 连接（收音频）    ← main.ts 里登记
 *   3. 本服务 ↔ 腾讯云：WS 连接（发文本收音频）← 本文件管理
 *   三者用 sessionId 串起来。
 *
 * 【关键机制 1：事件驱动】
 * AiService emit 的 start/chunk/end/error 事件
 * 由 @OnEvent(AI_TTS_STREAM_EVENT) 统一接收分发。
 *
 * 【关键机制 2：pendingChunks 缓冲】
 * 腾讯 WS 握手需要时间（几百毫秒），而 AI 的 chunk
 * 可能来得更早。没 ready 之前先把 chunk 攒进数组，
 * 收到腾讯 ready=1 信号后一次性 flush——
 * 经典的"生产快于消费就先入队"模式。
 *
 * 【关键机制 3：流式 TTS 协议（腾讯 WS v2）】
 *   客户端 → 腾讯：{ action: 'ACTION_SYNTHESIS', data: 文本 }
 *                  { action: 'ACTION_COMPLETE' }   （文本发完了）
 *   腾讯 → 客户端：文本帧（ready=1 / code / final=1）
 *                  二进制帧（mp3 音频数据，直接转发给浏览器）
 */

import { Inject, Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, randomUUID } from 'node:crypto';
import { OnEvent } from '@nestjs/event-emitter';
import { AI_TTS_STREAM_EVENT, type AiTtsStreamEvent } from '../common/stream-events.js';
import WebSocket from 'ws';

/**
 * 一个 TTS 会话的完整运行时状态
 * （浏览器连接 + 腾讯连接 + 缓冲 + 状态标记）
 */
type ClientSession = {
  sessionId: string;
  clientWs: WebSocket;        // 浏览器侧的 WS 连接（收音频的通道）
  tencentWs?: WebSocket;      // 腾讯云侧的 WS 连接（可能还没建/已断开）
  ready: boolean;             // 腾讯连接是否就绪（收到过 ready=1）
  pendingChunks: string[];    // 未就绪期间缓存的文本片段
  closed: boolean;            // 会话是否已关闭（防止僵尸回调再发消息）
};

@Injectable()
export class TtsRelayService implements OnModuleDestroy {
  private readonly logger = new Logger(TtsRelayService.name);
  // 会话表：sessionId → 会话状态（核心数据结构）
  private readonly sessions = new Map<string, ClientSession>();
  // 腾讯云凭证与参数（从 .env 读）
  private readonly secretId: string;
  private readonly secretKey: string;
  private readonly appId: number;
  private readonly voiceType: number;

  constructor(@Inject(ConfigService) configService: ConfigService) {
    this.secretId = configService.get<string>('SECRET_ID') ?? '';
    this.secretKey = configService.get<string>('SECRET_KEY') ?? '';
    // .env 里全是字符串，Number() 转数字
    this.appId = Number(configService.get<string>('APP_ID') ?? 0);
    // 音色 ID：101001 通用女声等，具体见腾讯云音色列表
    this.voiceType = Number(configService.get<string>('TTS_VOICE_TYPE') ?? 101001);
  }

  /**
   * 生命周期钩子：应用关闭时（Ctrl+C / 进程退出）
   * 优雅地关闭所有会话——不然腾讯云那头会留下半开连接
   */
  onModuleDestroy(): void {
    for (const session of this.sessions.values()) {
      this.closeSession(session.sessionId, 'module destroy');
    }
  }

  // ============================================================
  // 连接管理：浏览器 WS 的登记 / 注销（main.ts 调用）
  // ============================================================

  /**
   * 浏览器 WS 连上来了，登记进会话表
   * @param clientWs 浏览器侧连接
   * @param wantedSessionId 前端指定的旧 sessionId（断线重连用），
   *                        不传则新生成 UUID
   * @returns 实际使用的 sessionId（会回发给前端）
   */
  registerClient(clientWs: WebSocket, wantedSessionId?: string): string {
    // 前端传了就用它（重连续传），否则生成新 UUID
    const sessionId = wantedSessionId?.trim() || randomUUID();
    // 同一个 sessionId 重复连接（页面刷新/断线重连）：
    // 先关掉旧会话再登记新的，保证一个 id 只有一条活跃连接
    const existing = this.sessions.get(sessionId);
    if (existing) {
      this.closeSession(sessionId, 'client reconnected');
    }

    this.sessions.set(sessionId, {
      sessionId,
      clientWs,
      // 注意：此刻还没建腾讯连接——等 start 事件来了才建
      ready: false,
      pendingChunks: [],
      closed: false,
    });
    // 第一条消息：把 sessionId 告诉前端
    // （前端后续请求 SSE 接口时要带上它）
    this.sendClientJson(clientWs, { type: 'session', sessionId });
    this.logger.log(`TTS client connected: ${sessionId}`);
    return sessionId;
  }

  /**
   * 浏览器断开连接（main.ts 的 close 回调里调用）
   * → 连带清理整个会话（包括腾讯云连接）
   */
  unregisterClient(sessionId: string): void {
    this.closeSession(sessionId, 'client disconnected');
  }

  // ============================================================
  // 事件处理：接收 AiService 发来的 start/chunk/end/error
  // ============================================================

  /**
   * @OnEvent：订阅事件总线上的 AI_TTS_STREAM_EVENT 事件。
   * AiService / AiController 每发一个事件，这里就收到一次
   */
  @OnEvent(AI_TTS_STREAM_EVENT)
  handleAiStreamEvent(event: AiTtsStreamEvent): void {
    // 按 sessionId 找会话；找不到（比如 SSE 请求带了个
    // 没登记过的 id，或会话已关闭）直接忽略，不影响文字通道
    const session = this.sessions.get(event.sessionId);
    if (!session) return;

    switch (event.type) {
      // ---------- 对话开始：建/复用腾讯云连接 ----------
      case 'start': {
        // 幂等：已连接就复用；断了/没建过就新建
        this.ensureTencentConnection(session);
        // 通知前端："语音合成链路已启动"（前端可以显示状态）
        this.sendClientJson(session.clientWs, {
          type: 'tts_started',
          sessionId: session.sessionId,
          query: event.query,
        });
        break;
      }
      // ---------- 收到一个文本片段：送腾讯云合成 ----------
      case 'chunk': {
        // trim：去掉首尾空白（纯空白片段送 TTS 没意义）
        const chunk = event.chunk?.trim();
        if (!chunk) return;
        // 腾讯连接还没就绪 → 先进缓冲队列，
        // 等 ready 信号到了由 flushPendingChunks 补发
        if (!session.ready || !session.tencentWs || session.tencentWs.readyState !== WebSocket.OPEN) {
          session.pendingChunks.push(chunk);
          return;
        }
        this.sendTencentChunk(session, chunk);
        break;
      }
      // ---------- 文本流结束：收尾 ----------
      case 'end': {
        // 把缓冲里可能还没发出去的 chunk 全部补发
        this.flushPendingChunks(session);
        // 告诉腾讯云"文本全部发完了"，
        // 它会把最后一段音频合成完并返回 final=1
        if (session.tencentWs && session.tencentWs.readyState === WebSocket.OPEN) {
          session.tencentWs.send(
            JSON.stringify({
              session_id: session.sessionId,
              action: 'ACTION_COMPLETE',
            }),
          );
        }
        break;
      }
      // ---------- 用户中途点了"停止"：立即放弃合成 ----------
      case 'cancel': {
        // 1) 丢弃还没发出去的文本（它们不会再被合成）
        session.pendingChunks.length = 0;
        // 2) 通知前端"已取消，停止播放"
        this.sendClientJson(session.clientWs, { type: 'tts_cancelled' });
        // 3) 关闭腾讯连接：丢弃已发出但还在合成中的任务。
        //    【注意】这里不调 closeSession——浏览器 WS 和会话要保留，
        //    这样用户停止后还能继续下一轮对话；下一轮 start 事件
        //    会触发 ensureTencentConnection 重建一条干净的腾讯连接。
        if (session.tencentWs && session.tencentWs.readyState < WebSocket.CLOSING) {
          session.tencentWs.close();
        }
        break;
      }
      // ---------- AI 生成出错：通知前端并清理 ----------
      case 'error': {
        this.sendClientJson(session.clientWs, {
          type: 'tts_error',
          message: event.error,
        });
        this.closeSession(session.sessionId, 'ai stream error');
        break;
      }
    }
  }

  // ============================================================
  // 腾讯云连接管理
  // ============================================================

  /**
   * 确保当前会话有一条可用的腾讯云 WS 连接
   * 已连接/连接中（readyState <= OPEN 即 CONNECTING/OPEN）→ 直接返回复用
   * 没有 → 新建连接并挂上 4 类事件处理器
   */
  private ensureTencentConnection(session: ClientSession): void {
    // CONNECTING(0)/OPEN(1) 都算"已有连接"，避免重复建连
    if (session.tencentWs && session.tencentWs.readyState <= WebSocket.OPEN) {
      return;
    }
    // 凭证缺失：提前告知前端，而不是让连接莫名失败
    if (!this.secretId || !this.secretKey || !this.appId) {
      this.sendClientJson(session.clientWs, {
        type: 'tts_error',
        message: 'TTS 凭证缺失，请检查 SECRET_ID/SECRET_KEY/APP_ID',
      });
      return;
    }

    // 生成带 HMAC 签名的连接 URL（见 buildTencentTtsWsUrl）
    const url = this.buildTencentTtsWsUrl(session.sessionId);
    const tencentWs = new WebSocket(url);
    session.tencentWs = tencentWs;
    session.ready = false;

    // ---------- 连接打开 ----------
    tencentWs.on('open', () => {
      this.logger.log(`Tencent TTS ws opened: ${session.sessionId}`);
    });

    // ---------- 收到腾讯消息（文本帧 / 二进制音频帧） ----------
    tencentWs.on('message', (data, isBinary) => {
      // 会话已关闭：丢弃迟到的消息，防止给已断开的浏览器发数据
      if (session.closed) return;

      // 二进制帧 = mp3 音频数据 → 原样转发给浏览器播放
      // （不做任何解码，浏览器端用 MediaSource/Audio 播放）
      if (isBinary) {
        if (session.clientWs.readyState === WebSocket.OPEN) {
          session.clientWs.send(data, { binary: true });
        }
        return;
      }

      // 文本帧 = JSON 控制消息（ready/code/final 等）
      const raw = data.toString();
      let msg: Record<string, unknown> | undefined;
      try {
        msg = JSON.parse(raw) as Record<string, unknown>;
      } catch {
        return; // 非 JSON 忽略
      }

      // 腾讯说"我准备好了，可以发文本了"
      // → 把缓冲的 chunk 全部补发出去
      if (Number(msg.ready) === 1) {
        session.ready = true;
        this.flushPendingChunks(session);
      }

      // 错误码（code 非 0）→ 通知前端并关闭会话
      if (Number(msg.code) && Number(msg.code) !== 0) {
        this.sendClientJson(session.clientWs, {
          type: 'tts_error',
          message: String(msg.message ?? 'Tencent TTS error'),
          code: Number(msg.code),
        });
        this.closeSession(session.sessionId, 'tencent error');
        return;
      }

      // final=1：所有音频帧都已下发完毕（本次合成彻底结束）
      // → 转告前端（前端可以停止播放器/显示完成状态）
      if (Number(msg.final) === 1) {
        this.sendClientJson(session.clientWs, { type: 'tts_final' });
        // 【关键修复】主动关闭腾讯连接：一条 WS 连接只能合成一轮
        // （synthesis → complete → final 是一次完整的生命周期），
        // 不能拿来合成第二次。
        //
        // 为什么必须主动关？腾讯云在 final 之后不一定会立刻断开，
        // 可能把连接"晾"一段时间。这时下一轮对话的 start 事件到来，
        // ensureTencentConnection 看到 tencentWs 的 readyState 仍是
        // OPEN(1)，会误判"连接还活着"直接复用，接着往一个已结束的
        // 会话里发 ACTION_SYNTHESIS，腾讯就返回错误码 → 前端显示
        // "合成失败"。这就是"第一句正常、第二句合成失败"的根因。
        //
        // 主动 close 会触发下面的 on('close')，把 tencentWs 清空、
        // ready 复位；下一轮 start 就会新建一条连接，干净利落。
        if (session.tencentWs && session.tencentWs.readyState < WebSocket.CLOSING) {
          session.tencentWs.close();
        }
      }
    });

    // ---------- 连接出错 ----------
    tencentWs.on('error', (error) => {
      this.sendClientJson(session.clientWs, {
        type: 'tts_error',
        message: `Tencent ws error: ${error.message}`,
      });
    });

    // ---------- 连接关闭（含腾讯主动断开/超时） ----------
    tencentWs.on('close', () => {
      // 只清理"当前仍是这条连接"的引用。否则会出现竞态：
      // 用户停止(cancel 关连接)后立刻开始下一轮，新连接已建立，
      // 而旧连接迟到的 close 事件却把 session.tencentWs 误清空。
      if (session.tencentWs === tencentWs) {
        session.tencentWs = undefined;
        session.ready = false;
      }
    });
  }

  /**
   * 把缓冲队列里的 chunk 依次发出去（清空队列）
   * 在腾讯 ready=1 和 end 事件两个时机调用
   */
  private flushPendingChunks(session: ClientSession): void {
    // 没就绪就还不能发（end 事件时可能还没 ready）
    if (!session.ready || !session.tencentWs || session.tencentWs.readyState !== WebSocket.OPEN) {
      return;
    }
    // shift()：从队头取出，保证顺序
    while (session.pendingChunks.length > 0) {
      const chunk = session.pendingChunks.shift();
      if (!chunk) continue;
      this.sendTencentChunk(session, chunk);
    }
  }

  /**
   * 发送一个文本片段给腾讯云合成
   * （连接又断了的话重新入队，尽量不丢文本）
   */
  private sendTencentChunk(session: ClientSession, text: string): void {
    if (!session.tencentWs || session.tencentWs.readyState !== WebSocket.OPEN) {
      session.pendingChunks.push(text);
      return;
    }

    session.tencentWs.send(
      JSON.stringify({
        session_id: session.sessionId,
        // message_id：每条消息唯一 ID（时间戳+随机串），
        // 用于对账/排查，格式自定义
        message_id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        // 合成指令：把 data 里的文本合成语音
        action: 'ACTION_SYNTHESIS',
        data: text,
      }),
    );
  }

  // ============================================================
  // 会话清理
  // ============================================================

  /**
   * 关闭会话：断开两侧连接、从会话表移除
   * 所有清理路径（断线/出错/重连/应用关闭）都汇聚到这里
   */
  private closeSession(sessionId: string, reason: string): void {
    const session = this.sessions.get(sessionId);
    if (!session) return;
    // 先标记关闭：让迟到的腾讯消息处理器直接丢弃
    session.closed = true;

    // 关腾讯连接（readyState < CLOSING 即 CONNECTING/OPEN 才需要关）
    if (session.tencentWs && session.tencentWs.readyState < WebSocket.CLOSING) {
      session.tencentWs.close();
    }
    // 通知浏览器关闭原因，然后断开浏览器连接
    if (session.clientWs.readyState < WebSocket.CLOSING) {
      this.sendClientJson(session.clientWs, { type: 'tts_closed', reason });
      session.clientWs.close();
    }
    // 从会话表移除（此后同 id 再连 = 全新会话）
    this.sessions.delete(sessionId);
    this.logger.log(`TTS session closed: ${sessionId}, reason: ${reason}`);
  }

  /**
   * 给浏览器发 JSON 控制消息（统一出口：非 OPEN 状态一律不发）
   */
  private sendClientJson(clientWs: WebSocket, payload: Record<string, unknown>): void {
    if (clientWs.readyState !== WebSocket.OPEN) return;
    clientWs.send(JSON.stringify(payload));
  }

  /**
   * 构造腾讯云流式 TTS 的 WebSocket URL（含签名）
   *
   * 【腾讯云 WS 签名算法（重要知识点）】
   * 1. 收集所有请求参数（Action/AppId/Codec/... 不含 Signature）
   * 2. 按 key 字典序排序，拼成 k1=v1&k2=v2&...
   * 3. 拼签名原文：'GET' + host + path + '?' + 参数串
   *    （GET 是固定的 HTTP 动词占位，代表签名用途）
   * 4. HMAC-SHA1(secretKey, 原文) → base64 → 得到 Signature
   * 5. Signature 加入 URL 查询参数，发起 wss 连接
   *
   * 腾讯云用它验证"请求确实持有密钥的人发起的"，
   * 而密钥本身（secretKey）永远不出现在 URL 里。
   */
  private buildTencentTtsWsUrl(sessionId: string): string {
    // 当前秒级时间戳
    const now = Math.floor(Date.now() / 1000);
    // 参与签名的参数（值必须是原始类型，顺序不重要——后面会排序）
    const params: Record<string, string | number> = {
      Action: 'TextToStreamAudioWSv2', // 流式 TTS v2 接口名
      AppId: this.appId,               // 腾讯云账号的 AppId
      Codec: 'mp3',                    // 输出音频格式
      Expired: now + 3600,             // 签名有效期：1 小时
      SampleRate: 16000,               // 采样率 16k
      SecretId: this.secretId,         // 密钥 ID（公开部分）
      SessionId: sessionId,            // 会话 ID（和本地会话表对应）
      Speed: 0,                        // 语速 0=默认（-6~6）
      Timestamp: now,                  // 签名时间戳
      VoiceType: this.voiceType,       // 音色 ID
      Volume: 5,                       // 音量 0~10，默认 5
    };

    // 第 1-2 步：key 排序后拼参数串（签名串里值不做 URL 编码）
    const signStr = Object.keys(params)
      .sort()
      .map((k) => `${k}=${params[k]}`)
      .join('&');
    // 第 3 步：拼签名原文
    const rawStr = `GETtts.cloud.tencent.com/stream_wsv2?${signStr}`;
    // 第 4 步：HMAC-SHA1 + base64 生成签名
    const signature = createHmac('sha1', this.secretKey).update(rawStr).digest('base64');
    // 第 5 步：所有参数转字符串 + Signature 一起进 URL
    // URLSearchParams 会自动做 URL 编码（签名含 + / = 等特殊字符，必须编码）
    const searchParams = new URLSearchParams({
      ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])),
      Signature: signature,
    });

    return `wss://tts.cloud.tencent.com/stream_wsv2?${searchParams.toString()}`;
  }
}
