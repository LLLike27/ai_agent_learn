/**
 * ============================================================
 * 定时任务模块（job.module.ts）
 * ============================================================
 *
 * 【这个文件是干嘛的？】
 * 注册 JobService（调度核心）和 JobAgentService（后台 Agent）。
 *
 * 【学习要点：forwardRef 打破循环依赖（另一半）】
 * 循环依赖的完整链条：
 *   ToolModule（要 JobService）──import──> JobModule
 *   JobModule（要工具 token）──import──> ToolModule   ← 死循环！
 *
 * 解决：双方都用 forwardRef(() => 对方) 延迟引用：
 *   tool.module.ts:  imports: [forwardRef(() => JobModule)]
 *   job.module.ts:   imports: [forwardRef(() => ToolModule)]
 * 原理：正常 import 在模块初始化阶段立即解析，
 * 而 forwardRef 把解析推迟到所有模块初始化完之后，
 * 避免了"先有鸡还是先有蛋"的死锁。
 *
 * 【为什么 JobAgentService 注册在这里而不是 ai.module.ts？】
 * JobAgentService 只被 JobService 使用（定时任务执行者），
 * 就近注册在 JobModule，依赖关系更内聚。
 * 它注入的工具 token（SEND_MAIL_TOOL 等）来自 import 的 ToolModule。
 */

import { forwardRef, Module } from '@nestjs/common';
import { JobService } from './job.service.js';
import { JobAgentService } from '../ai/job-agent.service.js';
import { ToolModule } from '../tool/tool.module.js';

@Module({
  imports: [
    // forwardRef：打破与 ToolModule 的循环依赖（另一半在 tool.module.ts）
    forwardRef(() => ToolModule),
  ],
  providers: [
    JobService, // 调度核心：存库 + 注册调度器 + 触发执行
    JobAgentService, // 后台 Agent：拿着 instruction 跑工具循环
  ],
  // 导出 JobService：ToolModule 的 cron_job 工具要用它增删任务
  exports: [JobService],
})
export class JobModule { }
