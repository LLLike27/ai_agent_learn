/**
 * ============================================================
 * AI 对话服务（ai.service.ts）
 * ============================================================
 *
 * 【这个文件是干嘛的？】
 * 用 LCEL（LangChain 表达式语言）搭一条流式对话管道，
 * 一边把文本 chunk yield 给 SSE（页面打字机），
 * 一边把同样的 chunk 通过事件总线发给 TTS（语音合成）。
 *
 * 【LCEL 管道：prompt.pipe(model).pipe(parser)】
 *
 *   ChatPromptTemplate          ChatOpenAI             StringOutputParser
 *   系统提示+历史+{query}  →  填充后发给大模型  →  流式吐 chunk  →  提取纯字符串
 *
 * pipe() 把三个"可运行对象"串成一条 Runnable 链——
 * 这就是 LangChain 的核心抽象：一切皆 Runnable，皆可 pipe。
 * （对比 cron-job-tool 的 AiService 是手写 Agent Loop；
 *   本 demo 无工具调用，用 LCEL 三行搞定，非常简洁）
 *
 * 【双路输出的职责边界】
 *   yield chunk            → 文字通道（SSE → 浏览器显示）
 *   emit 'chunk' 事件      → 语音通道（→ TTS 合成 → WS 推音频）
 * 本服务对"音频怎么合成、推给谁"一无所知，全部交给事件监听方。
 *
 * 【记忆策略：截断（按消息数量）】
 * 用 LangChain 官方的 InMemoryChatMessageHistory 存历史，
 * 消息用标准类型 HumanMessage / AIMessage 表示（对应 memory-test 里的写法）：
 *
 *   1. 每个 conversationId 对应一个 InMemoryChatMessageHistory 实例
 *   2. 生成前 getMessages() 取回全部历史，slice(-MAX_MESSAGES)
 *      只保留最近 MAX_MESSAGES 条消息——按"消息条数"截断（不是按轮次）
 *   3. 历史通过 ChatPromptTemplate 的 MessagesPlaceholder 直接注入，
 *      而不是拼成字符串塞进占位符——这是 LangChain 处理对话记忆的
 *      标准姿势，好处是历史以结构化的消息列表存在，未来要换成
 *      持久化存储（Redis 等）只需替换 History 实现，业务代码不动
 *   4. 正常完成后，把本轮 HumanMessage(query) + AIMessage(answer)
 *      追加进历史
 *
 * 为什么选"截断"而不是"总结/检索"？
 *   - 语音对话通常就 3~10 轮，上下文窗口根本用不完，
 *     截断零成本、无损、实现最简单；
 *   - 总结每轮要多调一次 LLM，拖慢语音助手的首字响应；
 *   - 检索要向量库 + embedding，对单会话短上下文是过度设计。
 *
 * 【为什么记忆 key 用 conversationId 而不是 ttsSessionId？】
 * ttsSessionId 是"语音通道"的会话标识，TTS 断线重连会换新 id；
 * 而"对话记忆"应该贯穿整个页面会话，两者生命周期不同，
 * 必须解耦（这也和本 demo"文字/语音两通道解耦"的思路一致）。
 */

import { Inject, Injectable } from '@nestjs/common';
import { ChatOpenAI } from '@langchain/openai';
// ChatPromptTemplate：支持 SystemMessage / MessagesPlaceholder 的聊天模板
import { ChatPromptTemplate, MessagesPlaceholder } from '@langchain/core/prompts';
import type { Runnable } from '@langchain/core/runnables';
import { StringOutputParser } from '@langchain/core/output_parsers';
// 内存消息历史：把对话存进当前进程内存（LangChain 官方实现）
import { InMemoryChatMessageHistory } from '@langchain/core/chat_history';
// 消息类型：人类消息 / AI 消息（对应一问一答）
import { HumanMessage, AIMessage } from '@langchain/core/messages';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { AI_TTS_STREAM_EVENT, type AiTtsStreamEvent } from '../common/stream-events.js';

@Injectable()
export class AiService {
    // 搭好的 LCEL 管道（构造时创建一次，反复使用）
    private readonly chain: Runnable;

    /**
     * 对话记忆表：conversationId → 内存消息历史
     * 每个会话独立一个 InMemoryChatMessageHistory，互不干扰
     */
    private readonly histories = new Map<string, InMemoryChatMessageHistory>();

    /**
     * 滑动窗口大小：最多保留最近 12 条消息（≈ 6 轮对话）。
     * 注意单位是"消息条数"——HumanMessage 和 AIMessage 各算一条，
     * 所以 6 轮 = 12 条。
     */
    private readonly MAX_MESSAGES = 12;

    constructor(
        // 模型客户端（ai.module.ts 里注册的 'CHAT_MODEL' token）
        @Inject('CHAT_MODEL') model: ChatOpenAI,
        private readonly eventEmitter: EventEmitter2,
    ) {
        /**
         * 【为什么提示词要特意写成"口语化"】
         * 这个 demo 的回答会被直接送去做 TTS 语音合成！
         * 如果模型输出 "**加粗**"、"# 标题"、"- 列表"这类
         * Markdown 符号，语音引擎会把星号井号读出来，效果灾难。
         * 所以系统提示里必须明确禁止 Markdown、要求口语短句。
         */
        const systemPrompt = [
            '你是一个语音助手，你的回答会被转换成语音朗读，请务必遵守：',
            '1. 只用自然、口语化的中文短句回答；',
            '2. 不使用任何 Markdown 符号（如 * # - ` 等）和表情符号；',
            '3. 不分点罗列，用连贯的话把事情说清楚；',
            '4. 控制在 200 字以内。',
        ].join('\n');

        /**
         * 【为什么用 ChatPromptTemplate 而不是字符串模板？】
         * 字符串模板只能把"文本"塞进占位符；而 ChatPromptTemplate 支持
         * MessagesPlaceholder——它能把一个"消息数组"（历史对话）原样展开
         * 到对话里，保持 Human/AI 的角色结构。这正是对话记忆的标准姿势。
         *
         * 消息顺序：system 指令 → 历史消息（由占位符展开）→ 当前问题
         */
        const prompt = ChatPromptTemplate.fromMessages([
            ['system', systemPrompt],
            new MessagesPlaceholder('history'), // 历史消息在这里展开（注入时传数组）
            ['human', '{query}'], // 当前问题
        ]);

        // 三段管道：聊天模板 → 大模型 → 字符串解析器
        // StringOutputParser：把 AIMessageChunk 直接转成 string，
        // 这样下面 for await 拿到的就是纯文本片段
        this.chain = prompt.pipe(model).pipe(new StringOutputParser());
    }

    /**
     * 流式对话（异步生成器）
     *
     * @param query 用户问题（语音场景下 = ASR 识别出的文字）
     * @param ttsSessionId 语音会话 ID；传了才走 TTS 事件链路
     * @param conversationId 对话会话 ID；传了才启用记忆（存/读历史）
     * @yields AI 回答的每个文本片段
     */
    async *streamChain(
        query: string,
        ttsSessionId?: string,
        conversationId?: string,
    ): AsyncGenerator<string> {
        /**
         * 【关键：用一个 outcome 变量区分三种结束方式】
         * 生成器有三种收场路径，它们都会经过 finally：
         *   a. 循环正常走完            → 置 'done'     → finally 发 end
         *   b. 大模型中途抛错          → 置 'error'    → catch 里已发 error，finally 不再发
         *   c. 客户端断开 SSE（点停止/关页）→ 保持 'cancelled' → finally 发 cancel
         *
         * 为什么默认值是 'cancelled'？因为路径 c 是"被 return() 终止"，
         * 不会执行任何一行赋值，自然停在初始值上；而路径 a/b 都会显式赋值覆盖。
         */
        let outcome: 'done' | 'error' | 'cancelled' = 'cancelled';
        // 累积本轮 AI 回答的完整文本（正常结束时写进记忆）
        let answer = '';
        try {
            // ---------- 读历史（按消息数量截断） ----------
            // 有 conversationId 才读历史；slice(-N) 只保留最近 MAX_MESSAGES 条
            const historyMessages = conversationId
                ? (await this.getHistory(conversationId).getMessages()).slice(
                      -this.MAX_MESSAGES,
                  )
                : [];
            // chain.stream()：流式调用，拿到可异步迭代的 chunk 流；
            // { query } 填充 ['human','{query}']，{ history } 由 MessagesPlaceholder 展开
            const stream = await this.chain.stream({ query, history: historyMessages });
            for await (const chunk of stream) {
                // 累积完整回答（供写记忆用）
                answer += chunk;
                if (ttsSessionId) {
                    // 语音模式：把这个文本片段发给 TTS 侧合成音频
                    const event: AiTtsStreamEvent = {
                        type: 'chunk',
                        sessionId: ttsSessionId,
                        chunk,
                    };
                    this.eventEmitter.emit(AI_TTS_STREAM_EVENT, event);
                }
                // 文字模式：无条件 yield 给 SSE 通道
                yield chunk;
            }
            // 走到这里 = 循环自然结束（没抛错、没被中断）
            outcome = 'done';
        } catch (error) {
            outcome = 'error';
            // 出错也要通知 TTS 侧（它好清理会话、告知前端）
            if (ttsSessionId) {
                const errorEvent: AiTtsStreamEvent = {
                    type: 'error',
                    sessionId: ttsSessionId,
                    error: error instanceof Error ? error.message : String(error),
                };
                this.eventEmitter.emit(AI_TTS_STREAM_EVENT, errorEvent);
            }
            // 继续向上抛：SSE 通道也会收到错误
            throw error;
        } finally {
            /**
             * 【写记忆：只有"正常完成"才写入】
             * 被中断(cancelled)或出错(error)的回答是半截的，
             * 写进历史会让 AI 记住一句没说完的话，所以跳过。
             * 这也正是上面要用 answer 累积完整回答、到结束时才落库的原因。
             */
            if (conversationId && outcome === 'done') {
                const history = this.getHistory(conversationId);
                // 一问一答成对追加：HumanMessage + AIMessage
                await history.addMessage(new HumanMessage(query));
                await history.addMessage(new AIMessage(answer));
            }

            /**
             * 【关键修复：为什么事件必须放 finally？】
             *
             * 有三种方式会结束这个生成器：
             *   a. 正常跑完循环（outcome = 'done'）
             *   b. 中途抛错（outcome = 'error'，catch 已处理）
             *   c. 【最隐蔽】SSE 客户端中途断开浏览器页面 →
             *      RxJS 取消订阅 → 生成器被 return() →
             *      在 yield 点直接终止，不抛错，catch 不触发！
             *
             * 情况 b/c 下旧代码的 end 事件永远不会发出 →
             * TtsRelayService 不知道要收尾，腾讯云那头
             * 不发 ACTION_COMPLETE，连接一直悬挂到超时。
             *
             * finally 在三种情况下都会执行，把事件放这里就绝不丢失。
             * 但 end 只该在"正常结束"时发——被中断(cancelled)时发 end
             * 会让 TTS 把缓存文本全部补发合成，等于"停止"失效，
             * 所以被中断时改发 cancel，让 TTS 立即放弃。
             */
            if (ttsSessionId) {
                if (outcome === 'done') {
                    this.eventEmitter.emit(AI_TTS_STREAM_EVENT, {
                        type: 'end',
                        sessionId: ttsSessionId,
                    });
                } else if (outcome === 'cancelled') {
                    this.eventEmitter.emit(AI_TTS_STREAM_EVENT, {
                        type: 'cancel',
                        sessionId: ttsSessionId,
                    });
                }
                // outcome === 'error'：catch 里已经发过 error，这里不再发
            }
        }
    }

    /**
     * 获取（或惰性创建）某个会话的内存消息历史。
     * 同一个 conversationId 永远拿到同一个实例，保证记忆连续。
     */
    private getHistory(conversationId: string): InMemoryChatMessageHistory {
        let history = this.histories.get(conversationId);
        if (!history) {
            history = new InMemoryChatMessageHistory();
            this.histories.set(conversationId, history);
        }
        return history;
    }
}
