/**
 * ============================================================
 * 流式事件契约（common/stream-events.ts）
 * ============================================================
 *
 * 【这个文件是干嘛的？】
 * 定义 AiService → TtsRelayService 之间事件通信的"协议"：
 * 事件名常量 + 事件类型的可辨识联合（Discriminated Union）。
 *
 * 【事件生命周期】（和 AI 流式回答的生命周期一一对应）
 *
 *   start  ─→ 对话开始（TTS 侧开始建/复用腾讯云连接）
 *   chunk  ─→ 每产出一段文本（TTS 侧送去做语音合成）× N 次
 *   end    ─→ 文本流正常结束（TTS 侧通知腾讯云"我说完了"）
 *   cancel ─→ 用户中途点了"停止"（TTS 侧立刻放弃合成、停止播报）
 *   error  ─→ 出错（TTS 侧通知前端并清理会话）
 *
 * 【为什么 end 和 cancel 必须分开？】
 * 用户点"停止"会断开 SSE，后端生成器被 return() 终止——
 * 它也会走到 finally。如果这时还发 end，TTS 会把已缓存
 * 的文本全部补发合成、继续播报，等于"停止"失效。
 * 所以 finally 里要区分"正常走完(end)"和"被中断(cancel)"。
 *
 * 【为什么用 type 字段做可辨识联合？】
 * switch (event.type) 时 TypeScript 能自动收窄类型：
 *   case 'chunk' → 这时 event.chunk 一定存在（其他 case 没有此字段）
 * 既保证了类型安全，又让协议一目了然。
 *
 * 【sessionId 的作用】
 * 前端先连 WS 拿到 sessionId，再带着它请求 SSE 接口——
 * TtsRelayService 靠 sessionId 找到"该把音频推给哪个 WS 连接"。
 * 这就是双通道（SSE + WS）之间唯一的关联钥匙。
 */

// 事件名常量：emit 和 @OnEvent 必须用同一个字符串，
// 抽成常量防止两边手写出错（typo 会导致事件永远收不到）
export const AI_TTS_STREAM_EVENT = 'ai.tts.stream';

// 事件的五种形态：TS 编译期就锁死每种 type 携带哪些字段
export type AiTtsStreamEvent =
  | { type: 'start'; sessionId: string; query: string }
  | { type: 'chunk'; sessionId: string; chunk: string }
  | { type: 'end'; sessionId: string }
  | { type: 'cancel'; sessionId: string }
  | { type: 'error'; sessionId: string; error: string };
