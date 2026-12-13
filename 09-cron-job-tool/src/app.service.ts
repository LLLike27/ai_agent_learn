/**
 * ============================================================
 * 根服务（app.service.ts）
 * ============================================================
 *
 * 【服务是什么？】
 * 存放业务逻辑的类，用 @Injectable() 标记后可被 NestJS
 * 依赖注入容器管理，任何控制器/服务都能注入使用。
 *
 * 【本文件职责】
 * 最简单的示例服务：返回 "Hello World!"。
 *
 * 【学习要点】
 * - @Injectable()：把类注册为 Provider（提供者），
 *   别的类就能通过构造函数注入它
 * - 单例模式：整个应用中 AppService 只有一个实例
 */

import { Injectable } from '@nestjs/common';

@Injectable()
export class AppService {
  getHello(): string {
    return 'Hello World!';
  }
}
