import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { ValidationPipe } from '@nestjs/common';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  
  app.enableCors({
    origin: true,
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true, // 剔除 DTO 中未声明的多余字段
      transform: true, // 把请求数据转成 DTO 类实例（如 query 字符串自动转数字）
      forbidNonWhitelisted: true, // 传了未声明的字段直接报 400，而非静默剔除
    }),
  );

  await app.listen(process.env.PORT ?? 3000);
}

void bootstrap();
