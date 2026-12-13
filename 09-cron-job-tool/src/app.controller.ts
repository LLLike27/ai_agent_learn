/**
 * ============================================================
 * 根控制器（app.controller.ts）
 * ============================================================
 *
 * 【控制器是什么？】
 * 控制器负责"接 HTTP 请求、返回响应"，是 NestJS 的路由层。
 * @Controller() 里的字符串是路由前缀（这里为空 = 根路径）
 *
 * 【本文件职责】
 * 只有一个 GET / 接口，返回 Hello World。
 * 可以当健康检查用：服务活着就会返回这个字符串。
 *
 * 【学习要点：NestJS 请求流转】
 *   HTTP 请求 → Controller（路由/参数校验）→ Service（业务逻辑）→ 返回
 * 控制器要"瘦"，业务逻辑全部下沉到 Service。
 */

import { Controller, Get } from '@nestjs/common';
import { AppService } from './app.service.js';

@Controller()
export class AppController {
  /**
   * 构造函数注入（依赖注入的标准写法）：
   * 声明 private readonly appService: AppService 后，
   * NestJS 会自动把容器里的 AppService 实例传进来，
   * 不需要自己 new AppService()
   */
  constructor(private readonly appService: AppService) { }

  // @Get() 装饰器：把方法映射为 GET 请求处理函数
  // 没有传路径参数 = 匹配 GET /
  @Get()
  getHello(): string {
    // 直接把 Service 的结果返回，控制器不做任何业务逻辑
    return this.appService.getHello();
  }
}
