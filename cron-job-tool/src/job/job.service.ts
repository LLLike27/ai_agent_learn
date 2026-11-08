/**
 * ============================================================
 * 定时任务调度服务（job.service.ts）★ 调度核心 ★
 * ============================================================
 *
 * 【这个文件是干嘛的？】
 * 定时任务的"运行时管理中心"，职责三件事：
 *   1. 持久化：任务存 MySQL（重启不丢）
 *   2. 调度：把任务注册进 SchedulerRegistry（真正会"到点触发"）
 *   3. 执行：到点后调用 JobAgentService 跑 AI 完成任务
 *
 * 【核心设计：数据库是"真相"，调度器是"影子"】
 *   数据库 job 表     ←→   SchedulerRegistry（内存）
 *   （永久保存任务）          （进程重启即清空）
 *
 *   - addJob：先写库，再注册调度器
 *   - toggle：先改库，再启停调度器
 *   - 重启恢复：onApplicationBootstrap 把库里 enabled 的任务
 *     重新注册进调度器（这就是"持久化定时任务"的实现！）
 *
 * 【三种 type 与调度器 API 的对应关系】
 *   type='cron'  → CronJob        → addCronJob / getCronJobs
 *   type='every' → setInterval    → addInterval / getIntervals
 *   type='at'    → setTimeout     → addTimeout / getTimeouts
 * 任务 id（uuid）同时充当调度器里的注册名。
 */

import {
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
import { CronJob } from 'cron';
import { EntityManager } from 'typeorm';
import { Job } from './entities/job.entity.js';
import { JobAgentService } from '../ai/job-agent.service.js';

@Injectable()
export class JobService implements OnApplicationBootstrap {
  private readonly logger = new Logger(JobService.name);

  // EntityManager：TypeORM 的直接操作入口，
  // 不用 Repository 的写法（少注册一步，demo 里更省事）
  @Inject(EntityManager)
  private readonly entityManager: EntityManager;

  // 调度器注册表：所有运行中的定时器都登记在这里
  // （addCronJob/addInterval/addTimeout 注册，delete 移除）
  @Inject(SchedulerRegistry)
  private readonly schedulerRegistry: SchedulerRegistry;

  // 后台 AI 代理：到点后由它执行任务
  @Inject(JobAgentService)
  private readonly jobAgentService: JobAgentService;

  /**
   * 生命周期钩子：应用启动完成后执行
   *
   * 【定时任务的"重启恢复"就在这 10 行里】
   * 数据库里有任务、但调度器（内存）刚启动是空的 →
   * 把所有 isEnabled=true 的任务重新注册一遍。
   * 从此任务具备了跨重启的持久性。
   */
  async onApplicationBootstrap() {
    // 1. 查出所有启用状态的任务
    const enabledJobs = await this.entityManager.find(Job, {
      where: { isEnabled: true },
    });
    // 2. 拿到调度器里已注册的三类任务名单（正常情况下都是空的）
    const cronJobs = this.schedulerRegistry.getCronJobs();
    const intervals = this.schedulerRegistry.getIntervals();
    const timeouts = this.schedulerRegistry.getTimeouts();

    for (const job of enabledJobs) {
      // 3. 幂等检查：已注册过的（理论上重启后不会有）跳过，防止重复注册
      const alreadyRegistered =
        (job.type === 'cron' && cronJobs.has(job.id)) ||
        (job.type === 'every' && intervals.includes(job.id)) ||
        (job.type === 'at' && timeouts.includes(job.id));
      if (alreadyRegistered) continue;

      // 4. 注册进调度器（详见 startRuntime）
      await this.startRuntime(job);
    }
  }

  /**
   * 查询任务列表（给 cron_job 工具的 list 用）
   * 特点：把数据库状态和调度器状态 JOIN 起来看——
   * 每个任务额外附上 running 字段（现在是否真的在跑）
   */
  async listJobs() {
    // 按创建时间倒序（最新的在前）
    const jobs = await this.entityManager.find(Job, {
      order: { createdAt: 'DESC' },
    });

    // 拿到当前调度器里"活着"的任务名单
    const cronJobs = this.schedulerRegistry.getCronJobs();
    const intervalNames = this.schedulerRegistry.getIntervals();
    const timeoutNames = this.schedulerRegistry.getTimeouts();

    return jobs.map((job) => {
      // running = 库里启用 && 调度器里确实注册着
      // （理论上两者一致；不一致说明状态有 bug，一眼能看出来）
      const running =
        job.isEnabled &&
        ((job.type === 'cron' && cronJobs.has(job.id)) ||
          (job.type === 'every' && intervalNames.includes(job.id)) ||
          (job.type === 'at' && timeoutNames.includes(job.id)));

      return {
        ...job, // 展开实体所有字段
        running, // 附加运行时状态
      };
    });
  }

  /**
   * 新增任务（给 cron_job 工具的 add 用）
   *
   * 参数是 TypeScript 联合类型（Union）：
   * 传 type='cron' 时必须带 cron 字段，传 'every' 必须带 everyMs...
   * 编译期就强制"类型和对应字段"匹配，写错直接飘红
   */
  async addJob(
    input:
      | {
        type: 'cron';
        instruction: string;
        cron: string;
        isEnabled?: boolean;
      }
      | {
        type: 'every';
        instruction: string;
        everyMs: number;
        isEnabled?: boolean;
      }
      | {
        type: 'at';
        instruction: string;
        at: Date;
        isEnabled?: boolean;
      },
  ) {
    // entityManager.create：不碰数据库，只是造一个实体对象
    // （把联合类型"压扁"成一行：不适用的字段显式置 null）
    const entity = this.entityManager.create(Job, {
      instruction: input.instruction,
      type: input.type,
      cron: input.type === 'cron' ? input.cron : null,
      everyMs: input.type === 'every' ? input.everyMs : null,
      at: input.type === 'at' ? input.at : null,
      isEnabled: input.isEnabled ?? true, // 不传默认启用
      lastRun: null,
    });

    // 真正写库，返回带 id（uuid）、createdAt 的完整实体
    const saved = await this.entityManager.save(Job, entity);

    // 启用的任务立即注册调度器（马上开始生效）
    if (saved.isEnabled) {
      await this.startRuntime(saved);
    }

    return saved;
  }

  /**
   * 启用/停用任务（给 cron_job 工具的 toggle 用）
   * @param enabled 不传 = 取反当前状态；传了 = 设为指定值
   */
  async toggleJob(jobId: string, enabled?: boolean) {
    const job = await this.entityManager.findOne(Job, { where: { id: jobId } });
    // 找不到任务 → 抛 404（NestJS 会转成 HTTP 响应）
    if (!job) throw new NotFoundException(`Job not found: ${jobId}`);

    // 计算目标状态：enabled ?? !job.isEnabled
    // （传了用传的，没传就取反）
    const nextEnabled = enabled ?? !job.isEnabled;
    // 状态有变化才写库（省一次无意义的 UPDATE）
    if (job.isEnabled !== nextEnabled) {
      job.isEnabled = nextEnabled;
      await this.entityManager.save(Job, job);
    }

    // 同步调度器：启用 → 注册；停用 → 移除
    if (job.isEnabled) {
      await this.startRuntime(job);
    } else {
      this.stopRuntime(job);
    }

    return job;
  }

  // ============================================================
  // 私有方法：把任务注册进调度器（三种类型三条路）
  // ============================================================
  private async startRuntime(job: Job) {
    // ---------- 路线一：cron 类型 → CronJob ----------
    if (job.type === 'cron') {
      // 幂等检查：已注册过的先看情况
      const cronJobs = this.schedulerRegistry.getCronJobs();
      const existing = cronJobs.get(job.id);
      if (existing) {
        // 已存在但可能是 stop 状态 → start() 恢复即可
        existing.start();
        return;
      }

      // 新建 CronJob（按表达式循环触发）
      const runtimeJob = this.createCronJob(job);
      // 注册进调度器（以 job.id 为名，方便后续 stop/delete）
      this.schedulerRegistry.addCronJob(job.id, runtimeJob);
      runtimeJob.start();
      return;
    }

    // ---------- 路线二：every 类型 → setInterval ----------
    if (job.type === 'every') {
      // 幂等检查：已注册就什么都不做
      const names = this.schedulerRegistry.getIntervals();
      if (names.includes(job.id)) return;

      // 参数合法性校验
      if (typeof job.everyMs !== 'number' || job.everyMs <= 0) {
        throw new Error(`Invalid everyMs for job ${job.id}`);
      }

      // 原生 setInterval + 回调里跑 AI
      // 注意：回调是 async 的，但 setInterval 不会等它跑完——
      // 如果任务耗时 > 间隔，可能出现并发执行（demo 未处理）
      const ref = setInterval(async () => {
        this.logger.log(`run job ${job.id}, ${job.instruction}`);
        // 更新 lastRun（不阻塞主流程，无 await 也可）
        await this.entityManager.update(Job, job.id, { lastRun: new Date() });

        try {
          // 核心：把自然语言指令交给后台 Agent 执行
          const result = await this.jobAgentService.runJob(job.instruction);
          this.logger.log(`[job ${job.id}] ${result}`);
        } catch (e) {
          // 执行失败只记日志，不影响下次调度（容错）
          this.logger.error(
            `job ${job.id} agent execution error: ${(e as Error).message}`,
          );
        }
      }, job.everyMs);

      this.schedulerRegistry.addInterval(job.id, ref);
      return;
    }

    // ---------- 路线三：at 类型 → setTimeout（一次性） ----------
    if (job.type === 'at') {
      const names = this.schedulerRegistry.getTimeouts();
      if (names.includes(job.id)) return;

      if (!job.at) {
        throw new Error(`Invalid at for job ${job.id}`);
      }

      // 计算距离触发点的毫秒数。
      // Math.max(0, ...)：万一 at 是过去时间（比如服务停机期间错过了），
      // 立即触发（delay=0），而不是抛异常
      const delay = Math.max(0, job.at.getTime() - Date.now());
      const ref = setTimeout(async () => {
        this.logger.log(`run job ${job.id}, ${job.instruction}`);
        // at 类型执行完要做的两件清理：
        // 1) 更新 lastRun
        // 2) isEnabled 置 false（一次性任务执行过就"用完了"）
        await this.entityManager.update(Job, job.id, {
          lastRun: new Date(),
          isEnabled: false, // at 类型只执行一次：执行完自动停用
        });

        try {
          const result = await this.jobAgentService.runJob(job.instruction);
          this.logger.log(`[job ${job.id}] ${result}`);
        } catch (e) {
          this.logger.error(
            `job ${job.id} agent execution error: ${(e as Error).message}`,
          );
        }

        // 从调度器移除自己（timeout 本来只会触发一次，
        // 但注册表里的记录要清掉，保持"库 ↔ 调度器"一致）
        try {
          this.schedulerRegistry.deleteTimeout(job.id);
        } catch {
          // ignore（可能已被移除）
        }
      }, delay);

      this.schedulerRegistry.addTimeout(job.id, ref);
      return;
    }
  }

  // ============================================================
  // 私有方法：把任务从调度器移除（停用）
  // ============================================================
  private stopRuntime(job: Job) {
    // cron 类型：stop() 只是暂停（对象还在注册表里），
    // 下次 startRuntime 发现存在会直接 existing.start() 恢复
    if (job.type === 'cron') {
      const cronJobs = this.schedulerRegistry.getCronJobs();
      const runtimeJob = cronJobs.get(job.id);
      if (runtimeJob) runtimeJob.stop();
      return;
    }

    // every 类型：deleteInterval 彻底移除（不清除会一直空转！）
    if (job.type === 'every') {
      try {
        this.schedulerRegistry.deleteInterval(job.id);
      } catch {
        // ignore（本来就不存在）
      }
      return;
    }

    // at 类型：deleteTimeout 取消尚未触发的定时器
    if (job.type === 'at') {
      try {
        this.schedulerRegistry.deleteTimeout(job.id);
      } catch {
        // ignore
      }
      return;
    }
  }

  /**
   * 创建 CronJob 对象（cron 包库的类，不是实体）
   * CronJob(表达式, 回调)：每次表达式匹配时执行回调
   */
  private createCronJob(job: Job) {
    const cronExpr = job.cron ?? '';
    return new CronJob(cronExpr, async () => {
      this.logger.log(`run job ${job.id}, ${job.instruction}`);
      await this.entityManager.update(Job, job.id, { lastRun: new Date() });

      try {
        const result = await this.jobAgentService.runJob(job.instruction);
        this.logger.log(`[job ${job.id}] ${result}`);
      } catch (e) {
        this.logger.error(
          `job ${job.id} agent execution error: ${(e as Error).message}`,
        );
      }
    });
  }
}
