/**
 * ============================================================
 * 定时任务实体（job.entity.ts）
 * ============================================================
 *
 * 【这个文件是干嘛的？】
 * 定义数据库 job 表的结构（TypeORM 实体）。
 * AI 创建的每个定时任务 = 表里的一行记录。
 * 任务即使服务重启也不丢（下次启动时会被重新加载执行）。
 *
 * 【设计要点：三种类型共用一张表】
 * cron / every / at 三种任务用一张表存，
 * 三个时间字段（cron、everyMs、at）都设为 nullable：
 *   type='cron'  → 只填 cron 字段
 *   type='every' → 只填 everyMs 字段
 *   type='at'    → 只填 at 字段
 * 用不到的字段存 NULL。
 *
 * 【TypeORM 常用装饰器速查】
 *   @Entity()                  → 声明这是一个表实体
 *   @PrimaryGeneratedColumn()  → 自增主键
 *   @Column()                  → 普通列
 *   @CreateDateColumn()        → 插入时自动写入创建时间
 *   @UpdateDateColumn()        → 更新时自动刷新修改时间
 */

import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

// 任务类型的联合类型（限定只能取这三个值）
export type JobType = 'cron' | 'every' | 'at';

@Entity() // 对应数据库 job 表（TypeORM 默认用类名小写作表名）
export class Job {
  // uuid 主键：随机字符串（如 'a1b2c3...'），
  // 不用自增 id 是因为 uuid 不暴露业务量、且分布式安全
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // 任务指令：自然语言描述"要做什么"（JobAgent 执行时用它）
  // text 类型：不限长度（VARCHAR 上限 255 不够放长指令）
  @Column({ type: 'text' })
  instruction: string;

  // 任务类型，默认 'cron'
  @Column({ type: 'varchar', length: 10, default: 'cron' })
  type: JobType;

  // cron 类型使用（Cron 表达式）
  // nullable: true —— 不适用的类型存 NULL
  @Column({ type: 'varchar', length: 100, nullable: true })
  cron: string | null;

  // every 类型使用（间隔毫秒）
  @Column({ type: 'int', nullable: true })
  everyMs: number | null;

  // at 类型使用（指定触发时间点）
  @Column({ type: 'timestamp', nullable: true })
  at: Date | null;

  // 是否启用：toggle 工具切换的就是这个字段。
  // false = 暂停（数据库留着记录，调度器里移除）
  @Column({ default: true })
  isEnabled: boolean;

  // 上次执行时间：每次任务跑完更新，方便排查"到底有没有执行"
  @Column({ type: 'timestamp', nullable: true })
  lastRun: Date | null;

  // 创建时间：插入时 TypeORM 自动填
  @CreateDateColumn({ type: 'timestamp' })
  createdAt: Date;

  // 更新时间：每次 update 自动刷新
  @UpdateDateColumn({ type: 'timestamp' })
  updatedAt: Date;
}
