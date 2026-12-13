import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';
import {
  startLangfuseTracing,
  shutdownLangfuseTracing,
} from './observability/langfuse';

/** 应用启动入口：初始化可观测链路 → 创建 Nest 实例 → 挂载全局中间件/校验管道 → 监听端口 */
async function bootstrap() {
  // 需在创建 Nest 应用前启动 OpenTelemetry + Langfuse，确保后续请求链路都能采集到 span
  startLangfuseTracing();

  const app = await NestFactory.create(AppModule);

  // 开启优雅退出钩子，确保进程退出时触发各模块的 OnModuleDestroy（关闭 DB / MQ / ES / Neo4j 连接）
  app.enableShutdownHooks();
  process.once('beforeExit', () => {
    shutdownLangfuseTracing();
  });

  // 允许跨域并携带凭证（Cookie / Authorization 头）
  app.enableCors({
    origin: true,
    credentials: true,
  });

  // 全局参数校验与转换：自动剔除 DTO 未声明字段、拒绝多余字段、并按类型转换参数
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );

  await app.listen(process.env.PORT ?? 3000);
}
bootstrap();
