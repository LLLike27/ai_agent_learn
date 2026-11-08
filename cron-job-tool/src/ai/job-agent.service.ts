/**
 * ============================================================
 * 后台任务执行代理（job-agent.service.ts）★ 后台 Agent ★
 * ============================================================
 *
 * 【这个文件是干嘛的？】
 * 定时任务到点后，由它拿着任务的 instruction（自然语言指令）
 * 再跑一个完整的 Agent 循环，自主决定调用哪些工具完成任务。
 *
 * 【前台 Agent vs 后台 Agent —— 本项目最精妙的设计】
 *
 *   前台 AiService（ai.service.ts）        后台 JobAgentService（本文件）
 *   ─────────────────────────────         ─────────────────────────────
 *   触发者：用户 HTTP 请求                   触发者：定时器到点
 *   输入：  用户自由提问                     输入：  任务 instruction
 *   可用工具：全部 6 个（含 cron_job）        可用工具：4 个（不含 cron_job
 *                                           和 query_user —— 后台任务
 *   输出：  回答给用户看（可流式）              不该再创建定时任务）
 *   输出：  记录日志（无人观看）
 *
 * 为什么不给后台 Agent 配 cron_job？→ 防止套娃：
 * 任务执行时又创建新任务，可能产生无限循环。
 * （如果想支持"任务里再定时"，需要有防护设计）
 *
 * 【执行链路】
 * 定时器触发（job.service.ts）
 *   → jobAgentService.runJob("给张三发邮件提醒开会")
 *     → 模型决定调用 send_mail 工具
 *       → 真实邮件发出
 *     → 模型生成执行结果说明
 *   → JobService 把结果写进日志
 */

import { Inject, Injectable, Logger } from '@nestjs/common';
import { ChatOpenAI } from '@langchain/openai';
import {
  AIMessage,
  BaseMessage,
  HumanMessage,
  SystemMessage,
  ToolMessage,
} from '@langchain/core/messages';
import { Runnable } from '@langchain/core/runnables';

@Injectable()
export class JobAgentService {
  // NestJS 内置日志器，输出带类名前缀，方便在控制台过滤
  private readonly logger = new Logger(JobAgentService.name);
  private readonly modelWithTools: Runnable<BaseMessage[], AIMessage>;

  constructor(
    // 复用同一个 'CHAT_MODEL'（ToolModule 注册的模型实例）
    @Inject('CHAT_MODEL') model: ChatOpenAI,
    // 只注入 4 个"执行类"工具（不给 cron_job，防止任务套娃）
    @Inject('SEND_MAIL_TOOL') private readonly sendMailTool: any,
    @Inject('WEB_SEARCH_TOOL') private readonly webSearchTool: any,
    @Inject('DB_USERS_CRUD_TOOL') private readonly dbUsersCrudTool: any,
    @Inject('TIME_NOW_TOOL') private readonly timeNowTool: any,
  ) {
    this.modelWithTools = model.bindTools([
      this.sendMailTool,
      this.webSearchTool,
      this.dbUsersCrudTool,
      this.timeNowTool,
    ]);
  }

  /**
   * 执行一条定时任务指令
   * @param instruction 自然语言任务描述，如"给张三发邮件提醒他开会"
   * @returns 执行结果说明（会写入日志）
   *
   * Agent 循环结构和 AiService.runChain 相同，
   * 区别：系统提示词是"后台任务代理"人设，结果只进日志
   */
  async runJob(instruction: string): Promise<string> {
    const messages: BaseMessage[] = [
      new SystemMessage(
        '你是一个用于执行后台任务的智能代理。你会根据给定的任务指令，必要时调用工具（如 db_users_crud、send_mail、web_search、time_now 等）来查询或改写数据，然后给出清晰的步骤和结果说明。',
      ),
      // 用户的"任务指令"作为 HumanMessage 传给模型
      // （对模型来说就是一条普通指令，它会规划并调用工具完成）
      new HumanMessage(instruction),
    ];

    // 标准 Agent 循环（同 ai.service.ts，不再逐行重复注释）
    while (true) {
      const aiMessage = await this.modelWithTools.invoke(messages);
      messages.push(aiMessage);

      const toolCalls = aiMessage.tool_calls ?? [];

      // 没有工具调用 = 任务完成，返回执行报告
      if (!toolCalls.length) {
        return String(aiMessage.content ?? '');
      }

      for (const toolCall of toolCalls) {
        const toolCallId = toolCall.id || '';
        const toolName = toolCall.name;

        if (toolName === 'send_mail') {
          const result = await this.sendMailTool.invoke(toolCall.args);
          messages.push(
            new ToolMessage({
              tool_call_id: toolCallId,
              name: toolName,
              content: result,
            }),
          );
        } else if (toolName === 'web_search') {
          const result = await this.webSearchTool.invoke(toolCall.args);
          messages.push(
            new ToolMessage({
              tool_call_id: toolCallId,
              name: toolName,
              content: result,
            }),
          );
        } else if (toolName === 'db_users_crud') {
          const result = await this.dbUsersCrudTool.invoke(toolCall.args);
          messages.push(
            new ToolMessage({
              tool_call_id: toolCallId,
              name: toolName,
              content: result,
            }),
          );
        } else if (toolName === 'time_now') {
          const result = await this.timeNowTool.invoke({});
          messages.push(
            new ToolMessage({
              tool_call_id: toolCallId,
              name: toolName,
              content: JSON.stringify(result),
            }),
          );
        } else {
          // 比前台多了一个兜底：模型想调不存在的工具时记警告
          // （比如模型幻觉出 query_user —— 因为没绑定给它）
          this.logger.warn(`未知工具调用: ${toolName}`);
        }
      }
    }
  }
}
