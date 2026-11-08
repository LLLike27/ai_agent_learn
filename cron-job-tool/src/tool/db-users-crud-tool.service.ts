/**
 * ============================================================
 * 数据库用户 CRUD 工具（db-users-crud-tool.service.ts）
 * ============================================================
 *
 * 【这个文件是干嘛的？】
 * 定义 LangChain 工具 db_users_crud：让 AI 直接对
 * MySQL 数据库的 users 表做增删改查（通过 UsersService）。
 *
 * 【"一个工具顶五个工具"的设计模式】
 * LangChain 官方不建议注册太多工具（工具越多，模型选错概率越大）。
 * 这里把 5 种操作合并成 1 个工具：
 *   - 用 action 字段区分 create / list / get / update / delete
 *   - 其他字段（id、name、email）按需可选
 * 模型只需理解"一个数据库操作工具"，而不是 5 个零散工具。
 *
 * 【学习要点】
 * 1. z.enum()：限定参数只能取枚举值（模型传别的会被拦截）
 * 2. 每个分支都做参数校验 + 把结果转成自然语言返回给模型
 * 3. 所有失败分支都 return 字符串（绝不 throw），让模型能处理异常
 */

import { Inject, Injectable } from '@nestjs/common';
import { tool } from '@langchain/core/tools';
import { z } from 'zod';
// 复用 users 模块的 service（TypeORM 操作数据库）
import { UsersService } from '../users/users.service.js';

@Injectable()
export class DbUsersCrudToolService {
  readonly tool;

  // 注入用户服务：真正干数据库活的地方
  @Inject(UsersService)
  private readonly usersService: UsersService;

  constructor() {
    // ---------- 参数 schema：一个 action + 一组可选字段 ----------
    const dbUsersCrudArgsSchema = z.object({
      // z.enum：白名单枚举，模型只能从这 5 个值里选
      action: z
        .enum(['create', 'list', 'get', 'update', 'delete'])
        .describe('要执行的操作：create、list、get、update、delete'),
      id: z
        .number()
        .int()
        .positive() // 正整数（数据库自增主键）
        .optional()
        .describe('用户 ID（get / update / delete 时需要）'),
      name: z
        .string()
        .min(1)
        .max(50) // 长度限制和数据库表结构一致（varchar(50)）
        .optional()
        .describe('用户姓名（create 或 update 时可用）'),
      email: z
        .email()
        .max(50)
        .optional()
        .describe('用户邮箱（create 或 update 时可用）'),
    });

    this.tool = tool(
      async ({
        action,
        id,
        name,
        email,
      }: {
        action: 'create' | 'list' | 'get' | 'update' | 'delete';
        id?: number;
        name?: string;
        email?: string;
      }) => {
        // 按 action 分发到对应的处理逻辑（每个分支独立校验参数）
        switch (action) {
          // ============ 新增用户 ============
          case 'create': {
            // 先校验必填参数，缺了就返回提示（模型会转告用户）
            if (!name || !email) {
              return '创建用户需要同时提供 name 和 email。';
            }
            const created = await this.usersService.create({ name, email });
            return `已创建用户：ID=${(created as any).id}，姓名=${(created as any).name}，邮箱=${(created as any).email}`;
          }

          // ============ 查询全部用户 ============
          case 'list': {
            const users = await this.usersService.findAll();
            if (!users.length) {
              return '数据库中还没有任何用户记录。';
            }
            // 把数组拼成多行文本，模型好读、好向用户转述
            const lines = users
              .map(
                (u: any) =>
                  `ID=${u.id}，姓名=${u.name}，邮箱=${u.email}，创建时间=${u.createdAt?.toISOString?.() ?? ''}`,
              )
              .join('\n');
            return `当前数据库 users 表中的用户列表：\n${lines}`;
          }

          // ============ 查询单个用户 ============
          case 'get': {
            if (!id) {
              return '查询单个用户需要提供 id。';
            }
            const user = await this.usersService.findOne(id);
            if (!user) {
              return `ID 为 ${id} 的用户在数据库中不存在。`;
            }
            const u: any = user;
            return `用户信息：ID=${u.id}，姓名=${u.name}，邮箱=${u.email}，创建时间=${u.createdAt?.toISOString?.() ?? ''}`;
          }

          // ============ 更新用户 ============
          case 'update': {
            if (!id) {
              return '更新用户需要提供 id。';
            }
            // 只把"确实传了"的字段放进更新载荷（部分更新）
            const payload: any = {};
            if (name !== undefined) payload.name = name;
            if (email !== undefined) payload.email = email;
            if (!Object.keys(payload).length) {
              return '未提供需要更新的字段（name 或 email），本次不执行更新。';
            }
            // 先查存在性，避免盲改
            const existing = await this.usersService.findOne(id);
            if (!existing) {
              return `ID 为 ${id} 的用户在数据库中不存在。`;
            }
            await this.usersService.update(id, payload);
            // 更新后重新查一遍，返回最新数据
            const updated: any = await this.usersService.findOne(id);
            return `已更新用户：ID=${id}，姓名=${updated?.name}，邮箱=${updated?.email}`;
          }

          // ============ 删除用户 ============
          case 'delete': {
            if (!id) {
              return '删除用户需要提供 id。';
            }
            // 先查再删：为了在返回信息里带上被删用户的姓名/邮箱
            const existing: any = await this.usersService.findOne(id);
            if (!existing) {
              return `ID 为 ${id} 的用户在数据库中不存在，无需删除。`;
            }
            await this.usersService.remove(id);
            return `已删除用户：ID=${id}，姓名=${existing.name}，邮箱=${existing.email}`;
          }

          default:
            // z.enum 已拦截非法值，这行只是兜底
            return `不支持的操作: ${action}`;
        }
      },
      {
        name: 'db_users_crud',
        description:
          '对数据库 users 表执行增删改查操作。通过 action 字段选择 create/list/get/update/delete，并按需提供 id、name、email 等参数。',
        schema: dbUsersCrudArgsSchema,
      },
    );
  }
}
