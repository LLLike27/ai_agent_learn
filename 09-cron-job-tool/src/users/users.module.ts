/**
 * ============================================================
 * 用户模块（users.module.ts）
 * ============================================================
 *
 * 【这个文件是干嘛的？】
 * 用户域的模块定义：注册控制器 + 服务，并导出服务。
 *
 * 【学习要点：exports 的意义】
 * providers 里的服务默认"私有"（只有本模块能用）。
 * exports: [UsersService] 把它公开，于是：
 *   - ToolModule 能注入 UsersService（db_users_crud 工具用）
 *   - AiModule 也能注入（虽然它用的是自己的内存版 UserService）
 * 这就是 NestJS 模块间共享服务的标准姿势。
 *
 * 【本模块的两个消费方】
 *   HTTP 请求 → UsersController → UsersService → MySQL
 *   AI 工具   → DbUsersCrudToolService → UsersService → MySQL
 * 同一份数据、同一个服务，两个入口。
 */

import { Module } from '@nestjs/common';
import { UsersService } from './users.service.js';
import { UsersController } from './users.controller.js';

@Module({
  controllers: [UsersController], // 注册路由控制器
  providers: [UsersService], // 注册服务（进 DI 容器）
  exports: [UsersService], // 对外导出：其他模块 import 本模块后可注入
})
export class UsersModule { }
