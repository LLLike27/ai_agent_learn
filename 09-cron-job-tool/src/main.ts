/**
 * ============================================================
 * 应用入口文件（main.ts）
 * ============================================================
 *
 * 【这个文件是干嘛的？】
 * NestJS 应用的启动入口。它做三件事：
 *   1. 基于 AppModule 创建一个 NestJS 应用实例
 *   2. 开启 CORS 跨域（让前端页面能直接调用本服务的接口）
 *   3. 监听端口，开始对外提供 HTTP 服务
 *
 * 【启动流程】
 * 执行 `pnpm run start:dev` 后，NestJS 会：
 *   加载 AppModule → 依次实例化所有 import 的子模块 →
 *   触发各模块的生命周期钩子（如 onApplicationBootstrap）→
 *   最后执行 app.listen() 开始监听请求
 *
 * 【学习要点】
 * - NestFactory.create() 是所有 Nest 应用的起点，接收根模块
 * - process.env.PORT：从环境变量读端口，?? 3000 表示没配就用 3000
 */

// NestFactory：NestJS 提供的工厂类，用于创建应用实例
import { NestFactory } from '@nestjs/core';
// 注意：ESM 项目里相对导入必须写 .js 后缀（编译后的真实文件名）
import { AppModule } from './app.module.js';

/**
 * 引导函数：整个应用的启动逻辑都写在这里
 * async 是因为创建 Nest 应用涉及异步初始化（读配置、连数据库等）
 */
async function bootstrap() {
  // create() 会递归解析 AppModule 上 import 的所有子模块，
  // 构建"依赖注入容器"（所有 @Injectable 服务都住在里面）
  const app = await NestFactory.create(AppModule);

  // 开启跨域
  // 浏览器有同源策略：前端页面（比如 http://localhost:5173）
  // 默认不能请求 http://localhost:3000 的接口，CORS 头就是放行凭证
  // origin: '*' 表示允许任何来源（学习用没问题，生产环境要写具体域名）
  app.enableCors({
    origin: '*',
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  });

  // 监听端口。PORT 环境变量没设置时，用 3000
  await app.listen(process.env.PORT ?? 3000);
}

// 顶层 await：ESM（package.json 里 "type": "module"）允许在模块顶层直接 await
// 不需要再写 bootstrap().then(...) 这种回调式启动
await bootstrap();
