import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { AuthService } from './auth.service';
import { LoginDto, RefreshTokenDto, RegisterDto } from './dto/auth.dto';
import {
  ResetPasswordByEmailDto,
  SendResetCodeDto,
} from '../user/dto/extra.dto';
import { Public } from './decorators/public.decorator';
import { CurrentUser } from './decorators/current-user.decorator';
import type { AuthUser } from './auth-user.interface';
import { Roles } from './decorators/roles.decorator';
import { RoleCode } from '../common/constants/roles';

/** 认证接口：标有 @Public() 的接口免登录，其余默认经过全局 JWT 守卫 */
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  /** 用户注册（需邮箱激活时会自动发送激活邮件） */
  @Public()
  @Post('register')
  register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  /** 账号密码登录，返回 accessToken + refreshToken + 用户权限信息 */
  @Public()
  @Post('login')
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  /** 使用 refreshToken 换取新的双 Token */
  @Public()
  @Post('refresh')
  refresh(@Body() dto: RefreshTokenDto) {
    return this.authService.refresh(dto.refreshToken);
  }

  /** 点击邮件中的激活链接验证邮箱 */
  @Public()
  @Get('verify-email')
  verifyEmail(@Query('token') token: string) {
    return this.authService.verifyEmail(token);
  }

  /** 发送邮箱找回密码验证码（带冷却与 TTL 限制） */
  @Public()
  @Post('password/reset/send-code')
  sendResetCode(@Body() dto: SendResetCodeDto) {
    return this.authService.sendResetCode(dto);
  }

  /** 校验邮箱验证码并重置密码 */
  @Public()
  @Post('password/reset')
  resetPassword(@Body() dto: ResetPasswordByEmailDto) {
    return this.authService.resetPasswordByEmail(dto);
  }

  /** 无状态 JWT：客户端丢弃 token 即可 */
  @Post('logout')
  logout() {
    return { message: '已退出登录' };
  }

  /** 获取当前登录用户详情（角色、权限、团队等） */
  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.authService.getMe(user.userId);
  }

  /** 获取具备审核权限的用户 ID 列表（供前端通知/指派使用） */
  @Get('reviewer-ids')
  @Roles(RoleCode.ADMIN, RoleCode.REVIEWER)
  getReviewerIds() {
    return this.authService.getReviewerIds();
  }
}
