/**
 * ============================================================
 * 用户实体（user.entity.ts）
 * ============================================================
 *
 * 【这个文件是干嘛的？】
 * 定义数据库 users 表结构（真实 MySQL 表，区别于 ai/user.service.ts
 * 的内存假数据）。表里的用户可以被 AI 通过 db_users_crud 工具增删改查。
 *
 * 【和 Job 实体的对比】
 *   User.id：@PrimaryGeneratedColumn() 默认自增数字（1,2,3...）
 *   Job.id ：@PrimaryGeneratedColumn('uuid') 随机字符串
 * 两种主键策略都常见：自增简单直观，uuid 不暴露量级。
 */

import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity() // 对应数据库 user 表（TypeORM 默认表名 = 类名小写）
export class User {
  // 自增数字主键：插入时数据库自动分配 1、2、3...
  @PrimaryGeneratedColumn()
  id: number;

  // varchar(50) 姓名（length 参数和 DTO 校验保持一致）
  @Column({
    length: 50,
  })
  name: string;

  @Column({
    length: 50,
  })
  email: string;

  // 创建/更新时间由 TypeORM 自动维护，业务代码不用管
  @CreateDateColumn({
    type: 'timestamp',
  })
  createdAt: Date;

  @UpdateDateColumn({
    type: 'timestamp',
  })
  updatedAt: Date;
}
