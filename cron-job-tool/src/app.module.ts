/**
 * ============================================================
 * 根模块（app.module.ts）
 * ============================================================
 *
 * 【这个文件是干嘛的？】
 * 整个应用的"总装配车间"。NestJS 是模块化架构：
 * 每个功能域（AI、定时任务、用户）是一个子模块，
 * 而这个文件负责把它们全部组装到一起，并注册全局基础设施
 * （数据库、配置、邮件、静态资源、调度器）。
 *
 * 【本项目的模块依赖图】
 *
 *   AppModule（总装配）
 *   ├── ScheduleModule        —— 定时调度基础设施（NestJS 官方）
 *   ├── TypeOrmModule         —— MySQL 数据库连接（存 users 表和 job 表）
 *   ├── ServeStaticModule     —— 托管 public/ 目录为静态网站（前端聊天页面）
 *   ├── ConfigModule          —— 读取 .env 文件（API Key 等敏感配置）
 *   ├── MailerModule          —— 邮件发送服务（SMTP）
 *   ├── UsersModule           —— 用户 CRUD（操作数据库 users 表）
 *   ├── JobModule             —— 定时任务管理（操作数据库 job 表 + 调度器）
 *   └── AiModule              —— AI 对话入口（前台 Agent + 工具）
 *        └── ToolModule       —— LangChain 工具集（供 Agent 调用）
 *
 * 【学习要点】
 * - @Module 装饰器的三个核心属性：imports / controllers / providers
 * - forRoot / forRootAsync：NestJS 惯用的"静态配置/动态配置"注册模式
 * - OnApplicationBootstrap 生命周期钩子：应用启动完成后自动执行
 */

import { Inject, Module, OnApplicationBootstrap } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AiModule } from './ai/ai.module.js';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MailerModule } from '@nestjs-modules/mailer';
import { ServeStaticModule } from '@nestjs/serve-static';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UsersModule } from './users/users.module.js';
import { User } from './users/entities/user.entity.js';
import { Job } from './job/entities/job.entity.js';
import { CronExpression, ScheduleModule, SchedulerRegistry } from '@nestjs/schedule';
import { JobModule } from './job/job.module.js';
import { CronJob } from 'cron';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

// ============================================================
// 兼容代码：在 ESM 项目中手动还原 CommonJS 的 __dirname
// ------------------------------------------------------------
// CommonJS（老 Node 规范）自带 __dirname（当前文件所在目录），
// 但 ESM（package.json "type": "module"）里没有这个变量，
// 所以这里通过 import.meta.url 手动计算，供下面 ServeStaticModule 使用
// ============================================================
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

@Module({
  // imports：声明本模块依赖哪些其他模块。
  // NestJS 会先初始化这些子模块，再把它们 exports 的服务放进依赖注入容器
  imports: [
    // ----------------------------------------------------------
    // 1. 定时调度模块（必须 forRoot() 初始化一次，全局只需注册一次）
    // 注册后，整个应用就能使用：
    //   - @Cron / @Interval / @Timeout 装饰器（声明式定时任务）
    //   - SchedulerRegistry 服务（代码动态增删定时任务，本项目核心用法）
    // ----------------------------------------------------------
    ScheduleModule.forRoot(),

    // ----------------------------------------------------------
    // 2. 数据库连接（TypeORM + MySQL）
    // synchronize: true —— 实体结构变了自动同步建表/改表（仅限开发环境！
    //                      生产环境会丢数据，要用 migration）
    // logging: true     —— 控制台打印每条 SQL，学习时非常直观
    // entities          —— 告诉 TypeORM 有哪些表实体（User、Job 两张表）
    // ----------------------------------------------------------
    TypeOrmModule.forRoot({
      type: 'mysql',
      host: 'localhost',
      port: 3306,
      username: 'root',
      password: '123456',
      database: 'hello',
      synchronize: true,
      logging: true,
      entities: [User, Job],
    }),

    // ----------------------------------------------------------
    // 3. 静态资源托管：把 public/ 目录变成静态网站
    // 访问 http://localhost:3000/ 时直接返回 public/index.html
    // （本项目用它托管前端聊天页面，无需另起前端服务）
    // ----------------------------------------------------------
    ServeStaticModule.forRoot({
      rootPath: join(__dirname, '..', 'public'),
    }),

    // AI 模块：对话入口 + 前台 Agent（详见 src/ai/）
    AiModule,

    // ----------------------------------------------------------
    // 4. 配置模块：启动时读取 .env 文件，注入 process.env
    // isGlobal: true —— 全局注册，任何模块都能直接注入 ConfigService，
    //                   不用在每个模块里重复 imports
    // 之后通过 configService.get('KEY') 取值（见 llm.service.ts）
    // ----------------------------------------------------------
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),

    // ----------------------------------------------------------
    // 5. 邮件模块：配置 SMTP 发件服务器
    // forRoot vs forRootAsync：
    //   forRoot      —— 配置是写死的静态值
    //   forRootAsync —— 配置需要"运行时动态计算"（这里要先注入
    //                   ConfigService 才能读到 .env 里的邮箱配置）
    // useFactory：工厂函数，参数是 inject 数组里注入的服务，返回配置对象
    // ----------------------------------------------------------
    MailerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        transport: {
          host: configService.get<string>('MAIL_HOST'), // SMTP 服务器地址
          port: Number(configService.get<string>('MAIL_PORT')), // 端口
          // .env 里存的都是字符串，'true' === 'true' 手动转成布尔值
          secure: configService.get<string>('MAIL_SECURE') === 'true',
          auth: {
            user: configService.get<string>('MAIL_USER'), // 发件邮箱账号
            pass: configService.get<string>('MAIL_PASS'), // 授权码/密码
          },
        },
        defaults: {
          // 默认发件人，发邮件时不指定 from 就用它
          from: configService.get<string>('MAIL_FROM'),
        },
      }),
    }),

    // 业务子模块
    UsersModule,
    JobModule,
  ],
  // 根控制器：处理 GET / （返回 Hello World，相当于健康检查）
  controllers: [AppController],
  // 根服务：被 AppController 依赖
  providers: [AppService],
})
export class AppModule implements OnApplicationBootstrap {
  // 注入调度器注册表：可以代码动态增删查定时任务
  // （真正复杂的用法在 src/job/job.service.ts，这里只做演示）
  @Inject(SchedulerRegistry)
  schedulerRegistry: SchedulerRegistry;

  /**
   * 生命周期钩子：所有模块初始化完成、应用启动后自动执行（只执行一次）
   *
   * 下面被注释的代码是 @nestjs/schedule 的三种定时任务用法演示：
   *
   * 【用法一：CronJob —— 按 Cron 表达式循环执行】
   * CronExpression.EVERY_SECOND 等价于 '* * * * * *'（每秒一次）
   * 流程：new CronJob(表达式, 回调) → addCronJob(名字, 任务) → start()
   * 停止：deleteCronJob(名字) —— 彻底删除；job.stop() —— 暂停可恢复
   *
   * 【用法二：Interval —— 按固定毫秒间隔循环执行】
   * 本质就是原生 setInterval()，只是交给 SchedulerRegistry 统一管理
   *
   * 【用法三：Timeout —— 延迟 X 毫秒后执行一次】
   * 本质就是原生 setTimeout()，同样由注册表统一管理
   *
   * 本项目真正的定时任务管理在 JobService（job/job.service.ts），
   * 它把上面三种用法封装成了 type=cron/every/at 三种任务类型。
   */
  async onApplicationBootstrap() {
    // const job = new CronJob(CronExpression.EVERY_SECOND, () => {
    //   console.log('run job');
    // });
    // this.schedulerRegistry.addCronJob('job1', job);
    // job.start();
    // setTimeout(() => {
    //   this.schedulerRegistry.deleteCronJob('job1');
    // }, 5000);

    // const intervalRef = setInterval(() => {
    //   console.log('run interval job');
    // }, 1000);
    // this.schedulerRegistry.addInterval('interval1', intervalRef);
    // setTimeout(() => {
    //   this.schedulerRegistry.deleteInterval('interval1');
    // }, 5000);

    // const timeoutRef = setTimeout(() => {
    //   console.log('run timeout job');
    // }, 3000);
    // this.schedulerRegistry.addTimeout('timeout1', timeoutRef);
    // setTimeout(() => {
    //   this.schedulerRegistry.deleteTimeout('timeout1');
    // }, 5000);
  }
}
