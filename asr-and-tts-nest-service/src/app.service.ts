/**
 * ============================================================
 * 根服务（app.service.ts）
 * ============================================================
 *
 * 最简单的示例服务：返回 Hello World（供 AppController 调用）。
 */

import { Injectable } from '@nestjs/common';

@Injectable()
export class AppService {
  getHello(): string {
    return 'Hello World!';
  }
}
