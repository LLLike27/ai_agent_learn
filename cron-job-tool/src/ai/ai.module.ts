/**
 * ============================================================
 * AI 模块（ai.module.ts）
 * ============================================================
 *
 * 【这个文件是干嘛的？】
 * 组装"前台 AI 助手"：注册对话控制器、对话服务，
 * 以及一个演示用的 query_user 工具（查内存里的假用户）。
 *
 * 【学习要点：在模块内定义 LangChain 工具的另一种姿势】
 * 其余工具都各自封装成 Service（tool/*.service.ts），
 * 而 query_user 工具直接在本模块用 useFactory 内联定义——
 * 两种方式效果相同，内联方式适合简单/临时的工具，
 * 独立 Service 方式便于复用和测试（推荐后者）。
 *
 * 【本模块和 ToolModule 的关系】
 * imports: [UsersModule, ToolModule]
 *   - UsersModule → 内存版 UserService（query_user 用）
 *   - ToolModule  → 6 个 token 工具 + CHAT_MODEL（AiService 全都要）
 */

import { Module } from '@nestjs/common';
import { AiService } from './ai.service.js';
import { AiController } from './ai.controller.js';
import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { UserService } from './user.service.js';
import { UsersModule } from '../users/users.module.js';
import { ToolModule } from '../tool/tool.module.js';

@Module({
  imports: [UsersModule, ToolModule],
  controllers: [AiController],
  providers: [
    AiService,
    // 内存版用户服务（假数据，重启即失，用于演示 query_user 工具）
    UserService,
    {
      // 内联定义 LangChain 工具并注册为 'QUERY_USER_TOOL' token
      provide: 'QUERY_USER_TOOL',
      // 工厂函数：注入 UserService，创建一个查用户的工具
      useFactory: (userService: UserService) => {
        // 参数 schema：只收一个 userId
        const queryUserArgsSchema = z.object({
          userId: z.string().describe('用户 ID，例如: 001, 002, 003'),
        });

        return tool(
          async ({ userId }: { userId: string }) => {
            const user = userService.findOne(userId);

            // 查不到时：把可用的 ID 列表也返回给模型，
            // 模型可以据此引导用户换正确的 ID（贴心的错误设计）
            if (!user) {
              const availableIds = userService
                .findAll()
                .map((u) => u.id)
                .join(', ');

              return `用户 ID ${userId} 不存在。可用的 ID: ${availableIds}`;
            }

            // 查到了：格式化成易读文本返回
            return `用户信息：\n- ID: ${user.id}\n- 姓名: ${user.name}\n- 邮箱: ${user.email}\n- 角色: ${user.role}`;
          },
          {
            name: 'query_user',
            description:
              '查询数据库中的用户信息。输入用户 ID，返回该用户的详细信息（姓名、邮箱、角色）。',
            schema: queryUserArgsSchema,
          },
        );
      },
      inject: [UserService],
    },
  ],
})
export class AiModule { }
