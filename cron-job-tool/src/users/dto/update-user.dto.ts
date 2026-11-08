/**
 * ============================================================
 * 更新用户 DTO（update-user.dto.ts）
 * ============================================================
 *
 * 【这个文件是干嘛的？】
 * 基于 CreateUserDto 快速生成"更新版"DTO：
 * 所有字段变为可选（Partial），支持部分更新。
 *
 * 【学习要点：PartialType 的妙用】
 * 手写 UpdateUserDto 要把 name/email 全抄一遍再加 ?，
 * PartialType(CreateUserDto) 一行搞定：
 *   CreateUserDto            →  UpdateUserDto
 *   name: string（必填）      →  name?: string（可选）
 *   email: string（必填）     →  email?: string（可选）
 * 连校验装饰器也会一并继承。
 * （@nestjs/mapped-types 是 NestJS 官方的 PartialType 提供者）
 */

import { PartialType } from '@nestjs/mapped-types';
import { CreateUserDto } from './create-user.dto.js';

// PartialType：把基类所有属性变成可选
export class UpdateUserDto extends PartialType(CreateUserDto) { }
