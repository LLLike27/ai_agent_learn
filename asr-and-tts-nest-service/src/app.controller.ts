/**
 * ============================================================
 * 根控制器（app.controller.ts）
 * ============================================================
 *
 * 只有一个 GET / 健康检查接口，返回 Hello World。
 * 真正的业务在 /ai（AI 对话）和 /speech（语音）两个子控制器里。
 */

import { Controller, Get } from '@nestjs/common';
import { AppService } from './app.service.js';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }
}
