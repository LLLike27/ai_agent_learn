/**
 * ============================================================
 * 工具模块（tool.module.ts）
 * ============================================================
 *
 * 【这个文件是干嘛的？】
 * 把所有 LangChain 工具集中注册到 NestJS 依赖注入容器，
 * 并导出供 AiModule / JobModule 使用。
 *
 * 【学习要点 1：自定义 Provider 的 token 注入模式】
 * 普通注入是"按类注入"（inject: [UsersService]）；
 * 但 LangChain 的 tool 对象不是类，无法按类注入。
 * 解决方案：字符串 token + useFactory：
 *
 *   {
 *     provide: 'SEND_MAIL_TOOL',          // 注册名（token）
 *     useFactory: (svc) => svc.tool,      // 工厂：从服务里取出工具对象
 *     inject: [SendMailToolService],      // 工厂的依赖
 *   }
 *
 * 使用方这样取：@Inject('SEND_MAIL_TOOL') private readonly sendMailTool
 *
 * 【学习要点 2：forwardRef 解决循环依赖】
 * ToolModule 需要 JobService（cron_job 工具要操作定时任务）
 * 而 JobModule 需要 ToolModule 的工具（JobAgent 执行任务要用工具）
 * → A import B、B import A = 循环依赖，NestJS 启动会报错！
 * 解决：两侧都改用 forwardRef(() => 对方模块) 延迟解析。
 * （另一侧在 job.module.ts 里）
 */

import { forwardRef, Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module.js';
import { LlmService } from './llm.service.js';
import { SendMailToolService } from './send-mail-tool.service.js';
import { WebSearchToolService } from './web-search-tool.service.js';
import { DbUsersCrudToolService } from './db-users-crud-tool.service.js';
import { TimeNowToolService } from './time-now-tool.service.js';
import { CronJobToolService } from './cron-job-tool.service.js';
import { JobModule } from '../job/job.module.js';

@Module({
  imports: [
    // UsersModule：db_users_crud 工具要用 UsersService 操作数据库
    UsersModule,
    // forwardRef：打破 ToolModule ↔ JobModule 的循环依赖
    // （cron_job 工具依赖 JobService；JobModule 又依赖本模块的工具）
    forwardRef(() => JobModule),
  ],
  providers: [
    // 各工具的"载体服务"：工具在它们的 constructor 里创建
    LlmService,
    SendMailToolService,
    WebSearchToolService,
    DbUsersCrudToolService,
    TimeNowToolService,
    CronJobToolService,
    // ---------- 以下是自定义 Provider：把"工具对象"注册进容器 ----------
    {
      // 大模型客户端：由 LlmService 工厂方法创建
      provide: 'CHAT_MODEL',
      useFactory: (llmService: LlmService) => llmService.getModel(),
      inject: [LlmService],
    },
    {
      // 发邮件工具：从 SendMailToolService 实例上取 .tool 属性
      provide: 'SEND_MAIL_TOOL',
      useFactory: (svc: SendMailToolService) => svc.tool,
      inject: [SendMailToolService],
    },
    {
      // 联网搜索工具
      provide: 'WEB_SEARCH_TOOL',
      useFactory: (svc: WebSearchToolService) => svc.tool,
      inject: [WebSearchToolService],
    },
    {
      // 数据库用户 CRUD 工具
      provide: 'DB_USERS_CRUD_TOOL',
      useFactory: (svc: DbUsersCrudToolService) => svc.tool,
      inject: [DbUsersCrudToolService],
    },
    {
      // 当前时间工具
      provide: 'TIME_NOW_TOOL',
      useFactory: (svc: TimeNowToolService) => svc.tool,
      inject: [TimeNowToolService],
    },
    {
      // 定时任务管理工具
      provide: 'CRON_JOB_TOOL',
      useFactory: (svc: CronJobToolService) => svc.tool,
      inject: [CronJobToolService],
    },
  ],
  // exports：把 token 对外导出，其他模块 import 本模块后
  // 就能用 @Inject('XXX') 注入这些工具
  exports: [
    'CHAT_MODEL',
    'SEND_MAIL_TOOL',
    'WEB_SEARCH_TOOL',
    'DB_USERS_CRUD_TOOL',
    'TIME_NOW_TOOL',
    'CRON_JOB_TOOL',
  ],
})
export class ToolModule { }
