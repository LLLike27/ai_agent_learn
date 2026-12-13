/**
 * ============================================================
 * 定时任务管理工具（cron-job-tool.service.ts）★ 本项目核心 ★
 * ============================================================
 *
 * 【这个文件是干嘛的？】
 * 定义 LangChain 工具 cron_job：让 AI 能创建/查看/开关服务端的定时任务。
 * 这是整个 demo 的灵魂——AI 不再只是"聊天"，而是能安排"未来的动作"。
 *
 * 【一句话流程】
 * 用户："1 分钟后给张三发邮件提醒开会"
 *   ↓ 前台 Agent 解析意图
 * 本工具 add 一个 type=at 的 Job（instruction="给张三发邮件提醒开会"）
 *   ↓ JobService 存 MySQL + 注册定时器
 * 1 分钟后定时器触发 → JobAgentService 拿着 instruction 再起一个
 *   后台 Agent 循环，自主调用 send_mail 等工具完成任务
 *
 * 【三种任务类型的设计（妙处所在）】
 *   type=cron  → CronJob（按表达式循环，如 "0 0 8 * * *" 每天早8点）
 *   type=every → setInterval（固定毫秒间隔循环，如每 60 秒）
 *   type=at    → setTimeout（到指定时刻只执行一次，执行后自动停用）
 * 分别对应 @nestjs/schedule 调度器的三种底层能力。
 *
 * 【学习要点：schema describe 就是给模型的提示词】
 * 下面 instruction 字段的 describe 写了一大段"填写规范"，
 * 这本质是在用参数描述做 Prompt Engineering——
 * 模型填参数前会读这段话，从而知道该填什么、不该填什么。
 */

import { Inject, Injectable } from '@nestjs/common';
import { tool } from '@langchain/core/tools';
import { z } from 'zod';
// JobService：真正管理定时任务的服务（存库 + 注册调度器）
import { JobService } from '../job/job.service.js';

@Injectable()
export class CronJobToolService {
  readonly tool;

  @Inject(JobService)
  private readonly jobService: JobService;

  constructor() {
    // ---------- 参数 schema ----------
    const cronJobArgsSchema = z.object({
      // action 决定这次调用要干什么（和 db_users_crud 同样的合并设计）
      action: z
        .enum(['list', 'add', 'toggle'])
        .describe('要执行的操作：list、add、toggle'),
      id: z.string().optional().describe('任务 ID（toggle 时需要）'),
      enabled: z
        .boolean()
        .optional()
        .describe('是否启用（toggle 可选；不传则自动取反）'),
      // ---------- 以下都是 add 时需要的字段 ----------
      type: z
        .enum(['cron', 'every', 'at'])
        .optional()
        .describe(
          '任务类型（add 时需要）：cron（按 Cron 表达式循环执行）/ every（按固定间隔毫秒循环执行）/ at（在指定时间点执行一次，执行后自动停用）',
        ),
      instruction: z
        .string()
        .optional()
        .describe(
          // 这段 describe 是给模型的"填写规范"，非常关键：
          // 1) 去掉定时部分只留"要做什么"
          // 2) 必须是自然语言，不能是工具调用代码
          // 3) 保持用户原话，不要擅自改写
          // 这样保证了将来 JobAgent 拿到的 instruction 语义正确
          '任务说明/指令（add 时需要）。要求：\n1) 从用户自然语言中去掉“什么时候执行”的定时部分后，保留纯粹要执行的任务内容。\n2) 必须是自然语言描述，不能是工具调用或代码（例如不能写 send_mail(...) / db_users_crud(...) / web_search(...)）。\n3) 不要擅自补全细节或改写成脚本。',
        ),
      cron: z
        .string()
        .optional()
        .describe('Cron 表达式（type=cron 时需要，例如 */5 * * * * *）'),
      everyMs: z
        .number()
        .int()
        .positive()
        .optional()
        .describe('固定间隔毫秒（type=every 时需要，例如 60000 表示每分钟执行一次）'),
      at: z
        .string()
        .optional()
        .describe(
          '指定触发时间点（type=at 时需要，ISO 字符串，例如 2026-03-18T12:34:56.000Z；到点执行一次后自动停用）',
        ),
    });

    this.tool = tool(
      async ({
        action,
        id,
        enabled,
        type,
        instruction,
        cron,
        everyMs,
        at,
      }: {
        action: 'list' | 'add' | 'toggle';
        id?: string;
        enabled?: boolean;
        type?: 'cron' | 'every' | 'at';
        instruction?: string;
        cron?: string;
        everyMs?: number;
        at?: string;
      }) => {
        switch (action) {
          // ============ 列出所有定时任务 ============
          case 'list': {
            const jobs = await this.jobService.listJobs();
            if (!jobs.length) return '当前没有任何定时任务。';
            // 逐条格式化成一行的文本清单（模型易读）
            const lines = jobs
              .map((j: any) => {
                return `id=${j.id} type=${j.type} enabled=${j.isEnabled} running=${j.running} cron=${j.cron ?? ''} everyMs=${j.everyMs ?? ''} at=${j.at instanceof Date ? j.at.toISOString() : j.at ?? ''} instruction=${j.instruction ?? ''}`;
              })
              .join('\n');
            return `当前定时任务列表（type 说明：cron=按表达式循环；every=按间隔循环；at=到点执行一次后自动停用）：\n${lines}`;
          }

          // ============ 新增定时任务 ============
          case 'add': {
            // 先做通用必填校验
            if (!type) return '新增任务需要提供 type（cron/every/at）。';
            if (!instruction) return '新增任务需要提供 instruction。';

            // ---------- 子分支 1：Cron 表达式循环任务 ----------
            if (type === 'cron') {
              if (!cron) return 'type=cron 时需要提供 cron。';
              const created = await this.jobService.addJob({
                type,
                instruction,
                cron,
                isEnabled: true, // 新建即启用
              });
              return `已新增定时任务：id=${(created as any).id} type=cron cron=${(created as any).cron} enabled=${(created as any).isEnabled}`;
            }

            // ---------- 子分支 2：固定间隔循环任务 ----------
            if (type === 'every') {
              if (typeof everyMs !== 'number' || everyMs <= 0) {
                return 'type=every 时需要提供 everyMs（正整数，单位毫秒）。';
              }
              const created = await this.jobService.addJob({
                type,
                instruction,
                everyMs,
                isEnabled: true,
              });
              return `已新增定时任务：id=${(created as any).id} type=every everyMs=${(created as any).everyMs} enabled=${(created as any).isEnabled}`;
            }

            // ---------- 子分支 3：一次性到点任务 ----------
            if (type === 'at') {
              if (!at) return 'type=at 时需要提供 at（ISO 时间字符串）。';
              // 校验时间格式是否合法（NaN 说明模型传了坏字符串）
              const date = new Date(at);
              if (Number.isNaN(date.getTime())) {
                return 'type=at 的 at 不是合法的 ISO 时间字符串。';
              }
              const created = await this.jobService.addJob({
                type,
                instruction,
                at: date,
                isEnabled: true,
              });
              return `已新增定时任务：id=${(created as any).id} type=at at=${(created as any).at?.toISOString?.() ?? ''} enabled=${(created as any).isEnabled}`;
            }

            return `不支持的任务类型: ${type}`;
          }

          // ============ 启用/停用任务 ============
          case 'toggle': {
            if (!id) return 'toggle 任务需要提供 id。';
            // enabled 不传 = 取反当前状态；传了 = 设成指定值
            const updated = await this.jobService.toggleJob(id, enabled);
            return `已更新任务状态：id=${(updated as any).id} enabled=${(updated as any).isEnabled}`;
          }

          default:
            return `不支持的操作: ${action}`;
        }
      },
      {
        name: 'cron_job',
        // 描述里再次强调三种类型的语义差别，帮模型选对类型
        description:
          '管理服务端定时任务（支持 list/add/toggle）。\n\n类型语义：\n- type=at：到指定时间点只执行一次，执行后自动停用。\n- type=every：按固定毫秒间隔循环执行。\n- type=cron：按 Cron 表达式循环执行。\n',
        schema: cronJobArgsSchema,
      },
    );
  }
}
