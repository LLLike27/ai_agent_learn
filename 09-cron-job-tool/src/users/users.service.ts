/**
 * ============================================================
 * 用户服务（users.service.ts）
 * ============================================================
 *
 * 【这个文件是干嘛的？】
 * 对真实 MySQL users 表做增删改查。
 * 双重身份：
 *   1. 给 UsersController 提供标准 REST 接口的业务实现
 *   2. 给 db_users_crud 工具复用（AI 操作数据库走这里）
 *
 * 【学习要点】
 * - EntityManager：TypeORM 的直接操作方式（vs Repository 模式），
 *   不需要在模块里 forFeature 注册，用起来更直接
 * - 每个方法直接返回 ORM 的 Promise，让调用方决定怎么用
 */

import { Inject, Injectable } from '@nestjs/common';
import { CreateUserDto } from './dto/create-user.dto.js';
import { UpdateUserDto } from './dto/update-user.dto.js';
import { EntityManager } from 'typeorm';
import { User } from './entities/user.entity.js';

@Injectable()
export class UsersService {
  // 注入 EntityManager（TypeORM 全局管理器）
  @Inject(EntityManager)
  entityManager: EntityManager;

  // 新增：save 会执行 INSERT 并返回带 id、时间戳的完整实体
  create(createUserDto: CreateUserDto) {
    return this.entityManager.save(User, createUserDto);
  }

  // 查全部：find(User) → SELECT * FROM user
  findAll() {
    return this.entityManager.find(User);
  }

  // 按条件查单个：不存在时返回 null
  findOne(id: number) {
    return this.entityManager.findOne(User, { where: { id } });
  }

  // 按主键更新：update(实体, id, 新值)
  update(id: number, updateUserDto: UpdateUserDto) {
    return this.entityManager.update(User, id, updateUserDto);
  }

  // 按主键删除
  remove(id: number) {
    return this.entityManager.delete(User, id);
  }
}
