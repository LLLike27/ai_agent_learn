/**
 * ============================================================
 * 用户控制器（users.controller.ts）
 * ============================================================
 *
 * 【这个文件是干嘛的？】
 * 标准 RESTful CRUD 接口，路由前缀 /users：
 *   POST   /users      → 新增
 *   GET    /users      → 查全部
 *   GET    /users/:id  → 查单个
 *   PATCH  /users/:id  → 部分更新
 *   DELETE /users/:id  → 删除
 *
 * 这是 NestJS 脚手架自动生成的资源控制器，
 * 主要是给人工测试/前端调试用；AI 走 db_users_crud 工具同款数据。
 *
 * 【学习要点】
 * - @Body()：取请求体（自动用 DTO 校验，配合 ValidationPipe）
 * - @Param('id')：取路径参数（注意 URL 参数天生是字符串，
 *   +id 一元加号转成数字，和 service 的 number 参数对齐）
 * - PATCH vs PUT：PATCH 部分更新（只传要改的字段），PUT 全量替换
 */

import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
} from '@nestjs/common';
import { UsersService } from './users.service.js';
import { CreateUserDto } from './dto/create-user.dto.js';
import { UpdateUserDto } from './dto/update-user.dto.js';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) { }

  // POST /users  body: { "name": "张三", "email": "zs@qq.com" }
  @Post()
  create(@Body() createUserDto: CreateUserDto) {
    return this.usersService.create(createUserDto);
  }

  // GET /users  → 全部用户数组
  @Get()
  findAll() {
    return this.usersService.findAll();
  }

  // GET /users/1  → 单个用户
  @Get(':id')
  findOne(@Param('id') id: string) {
    // +id：字符串 '1' → 数字 1（URL 参数都是字符串）
    return this.usersService.findOne(+id);
  }

  // PATCH /users/1  body: { "name": "新名字" }（只传要改的）
  @Patch(':id')
  update(@Param('id') id: string, @Body() updateUserDto: UpdateUserDto) {
    return this.usersService.update(+id, updateUserDto);
  }

  // DELETE /users/1
  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.usersService.remove(+id);
  }
}
