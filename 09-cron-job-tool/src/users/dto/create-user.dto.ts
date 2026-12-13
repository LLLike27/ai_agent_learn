/**
 * ============================================================
 * 创建用户 DTO（create-user.dto.ts）
 * ============================================================
 *
 * 【DTO 是什么？】
 * Data Transfer Object（数据传输对象）——定义"接口入参的形状"。
 * 为什么不直接用 User 实体接收请求？
 *   1. 安全：防止客户端乱传字段（比如把 id、createdAt 传进来覆盖）
 *   2. 校验：class-validator 装饰器自动校验格式，非法请求直接 400
 *
 * 【和 zod schema 的区别】（本项目两种都有，注意区分）
 *   class-validator（本文件）—— NestJS 生态，校验 HTTP 接口入参
 *   zod（tool/*.service.ts） —— LangChain 工具的参数 schema，
 *                                是给大模型看的"填表说明"
 * 职责相同（描述数据形状+校验），服务对象不同。
 */

import { IsEmail, IsNotEmpty, MaxLength } from 'class-validator';

export class CreateUserDto {
  // @IsNotEmpty：非空校验（空字符串/undefined 拒收）
  // @MaxLength(50)：最长 50（和数据库 varchar(50) 对齐）
  @IsNotEmpty()
  @MaxLength(50)
  name: string;

  // @IsEmail()：邮箱格式校验
  @IsNotEmpty()
  @IsEmail()
  @MaxLength(50)
  email: string;
}
