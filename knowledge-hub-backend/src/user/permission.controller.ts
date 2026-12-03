import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { PermissionService } from './permission.service.js';
import {
  AssignPermissionIdsDto,
  CreatePermissionDto,
  QueryPermissionDto,
  UpdatePermissionDto,
} from './dto/permission.dto.js';
import { RequirePermission } from '../auth/decorators/require-permission.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { RoleCode } from '../common/constants/roles.js';
import { SnowflakeIdPipe } from '../common/pipes/snowflake-id.pipe.js';

@Controller('permissions')
@Roles(RoleCode.ADMIN)
export class PermissionController {
  constructor(private readonly permissionService: PermissionService) {}

  @Get('list')
  @RequirePermission('system:permission')
  async list() {
    return this.permissionService.listAll();
  }

  @Get('tree')
  @RequirePermission('system:permission')
  async tree() {
    return this.permissionService.getTree();
  }

  @Get('page')
  @RequirePermission('system:permission')
  async page(@Query() query: QueryPermissionDto) {
    return this.permissionService.page(query);
  }

  @Get(':id/children')
  @RequirePermission('system:permission')
  async children(@Param('id', SnowflakeIdPipe) id: string) {
    return this.permissionService.getChildren(id);
  }

  @Get(':id')
  @RequirePermission('system:permission')
  async getById(@Param('id', SnowflakeIdPipe) id: string) {
    return this.permissionService.getById(id);
  }

  @Post()
  @RequirePermission('system:permission:create')
  async create(@Body() dto: CreatePermissionDto) {
    return this.permissionService.create(dto);
  }

  @Put(':id')
  @RequirePermission('system:permission:edit')
  async update(@Param('id', SnowflakeIdPipe) id: string, @Body() dto: UpdatePermissionDto) {
    return this.permissionService.update(id, dto);
  }

  @Delete(':id')
  @RequirePermission('system:permission:delete')
  async delete(@Param('id', SnowflakeIdPipe) id: string) {
    await this.permissionService.delete(id);
    return { message: '删除成功' };
  }
}
