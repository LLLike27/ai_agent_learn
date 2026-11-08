/**
 * ============================================================
 * 发送邮件工具（send-mail-tool.service.ts）
 * ============================================================
 *
 * 【这个文件是干嘛的？】
 * 定义 LangChain 工具 send_mail：让 AI 能真正发出电子邮件。
 * 底层用 @nestjs-modules/mailer（SMTP 协议）实现，
 * SMTP 配置在 app.module.ts 的 MailerModule 里统一注册。
 *
 * 【典型使用场景】
 * - 用户直接说"给 xxx@qq.com 发一封邮件说..."
 * - 定时任务到点后："每天早上 8 点给老板发日报"——
 *   JobAgent 拿着 instruction 自主决定调用本工具
 *
 * 【学习要点：zod schema —— 工具的"参数说明书"】
 * z.object({...}) 定义工具的参数结构，会连同 .describe()
 * 文本一起发给模型。模型就是照着这份说明书来填参数的：
 *   - z.string() / z.email() —— 参数类型（z.email 会校验邮箱格式）
 *   - .optional()            —— 可选参数
 *   - .describe('...')       —— 参数用途说明（给模型看的提示词！）
 * 描述写得越清楚，模型传参越准确。
 */

import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MailerService } from '@nestjs-modules/mailer';
import { tool } from '@langchain/core/tools';
import { z } from 'zod';

@Injectable()
export class SendMailToolService {
  // 工具实例：真正暴露给 AI 的 LangChain Tool 对象
  readonly tool;

  // 注入邮件服务（负责底层 SMTP 发送，配置在 app.module.ts）
  @Inject(MailerService)
  private readonly mailerService: MailerService;

  // 注入配置服务（读 .env 里的默认发件人）
  @Inject(ConfigService)
  private readonly configService: ConfigService;

  constructor() {
    // ---------- 第一步：定义参数 schema（模型的"填表说明"） ----------
    const sendMailArgsSchema = z.object({
      // z.email()：zod 内置邮箱格式校验，模型传错格式会被拦下
      to: z.email().describe('收件人邮箱地址，例如：someone@example.com'),
      subject: z.string().describe('邮件主题'),
      text: z.string().optional().describe('纯文本内容，可选'),
      html: z.string().optional().describe('HTML 内容，可选'),
    });

    // ---------- 第二步：定义工具（执行函数 + 元信息） ----------
    this.tool = tool(
      // 执行函数：参数由模型按 schema 生成后传入
      // TypeScript 类型这里手写了一遍（和 schema 保持一致）
      async ({
        to,
        subject,
        text,
        html,
      }: {
        to: string;
        subject: string;
        text?: string;
        html?: string;
      }) => {
        // 兜底发件人：.env 里的 MAIL_FROM
        const fallbackFrom = this.configService.get<string>('MAIL_FROM');

        // 真正发送邮件。text 和 html 至少有一个时才发得出去，
        // 所以下面用 ?? 做了缺省兜底，防止两个都没传导致发件失败
        await this.mailerService.sendMail({
          to, // 收件人
          subject, // 主题
          text: text ?? '（无文本内容）',
          html: html ?? `<p>${text ?? '（无 HTML 内容）'}</p>`,
          from: fallbackFrom,
        });

        // 【重要设计模式】工具返回的是"人类可读的结果字符串"，
        // 它会成为 ToolMessage 发回给模型。
        // 返回"已发送到 xxx"而不是抛异常，模型就能向用户转述结果；
        // 如果失败，也应该返回错误描述字符串让模型知道原因
        return `邮件已发送到 ${to}，主题为「${subject}」`;
      },
      {
        // 工具名：模型 tool_calls 里引用的就是它
        name: 'send_mail',
        // 工具描述：写清楚"需要什么、能干什么"，
        // 模型据此判断什么场景该调用这个工具
        description:
          '发送电子邮件。需要提供收件人邮箱、主题，可选文本内容和 HTML 内容。',
        // 绑定参数 schema：模型会看到 schema 里的每个字段及其 describe
        schema: sendMailArgsSchema,
      },
    );
  }
}
