/**
 * ============================================================
 * 内存版用户服务（user.service.ts）
 * ============================================================
 *
 * 【这个文件是干嘛的？】
 * 用 Map 在内存里模拟一个"用户数据库"，供 query_user 工具查询。
 * 数据不落盘——服务重启就恢复初始值（demo 演示用）。
 *
 * 【和 users/users.service.ts 的区别】（容易混淆！）
 *   本文件 UserService（ai/user.service.ts）
 *     → 内存假数据，赵云/诸葛亮/关羽……，ID 是 '001' 字符串
 *     → 给 query_user 工具用
 *   UsersService（users/users.service.ts）
 *     → 真实 MySQL users 表，ID 是自增数字
 *     → 给 db_users_crud 工具用
 *
 * 【学习要点】
 * - Map 是 JS 内置的键值对结构，.get/.set/.delete 做 CRUD 很方便
 * - Partial<Omit<User, 'id'>>：TypeScript 工具类型，
 *   "去掉 id 字段后，其余字段全变可选" —— 正好描述"部分更新"
 */

import { Injectable } from '@nestjs/common';

// 用户数据结构
type User = {
  id: string;
  name: string;
  email: string;
  role: string;
};

@Injectable()
export class UserService {
  // Map<string, User>：id → 用户对象
  // new Map([...]) 初始化时就塞入 6 条假数据
  private readonly users = new Map<string, User>([
    [
      '001',
      { id: '001', name: '赵云', email: 'zhaoyun@example.com', role: 'admin' },
    ],
    [
      '002',
      {
        id: '002',
        name: '诸葛亮',
        email: 'zhugeliang@example.com',
        role: 'manager',
      },
    ],
    [
      '003',
      { id: '003', name: '关羽', email: 'guanyu@example.com', role: 'user' },
    ],
    [
      '004',
      { id: '004', name: '张飞', email: 'zhangfei@example.com', role: 'user' },
    ],
    [
      '005',
      { id: '005', name: '刘备', email: 'liubei@example.com', role: 'owner' },
    ],
    [
      '006',
      {
        id: '006',
        name: '黄忠',
        email: 'huangzhong@example.com',
        role: 'user',
      },
    ],
  ]);

  // 查全部：Map 的 values() 是可迭代对象，Array.from 转成数组
  findAll(): User[] {
    return Array.from(this.users.values());
  }

  // 按 ID 查单个：不存在时 Map.get 返回 undefined
  findOne(id: string): User | undefined {
    return this.users.get(id);
  }

  // 新增（或覆盖同 ID）
  create(user: User): User {
    this.users.set(user.id, user);
    return user;
  }

  /**
   * 部分更新
   * Partial<Omit<User, 'id'>> 解析：
   *   Omit<User, 'id'>     → { name, email, role }（去掉 id）
   *   Partial<...>         → { name?, email?, role? }（全部可选）
   * 这样调用方可以只传想改的字段
   */
  update(id: string, partial: Partial<Omit<User, 'id'>>): User | undefined {
    const existing = this.users.get(id);
    if (!existing) {
      return undefined;
    }

    // 展开运算符合并：旧数据打底，partial 里传了的字段覆盖
    // id: existing.id 放最后 → 防止 partial 里混入 id 改掉主键
    const updated: User = {
      ...existing,
      ...partial,
      id: existing.id,
    };

    this.users.set(id, updated);
    return updated;
  }

  // 删除：Map.delete 返回布尔值（删成功 true / 不存在 false）
  remove(id: string): boolean {
    return this.users.delete(id);
  }
}
