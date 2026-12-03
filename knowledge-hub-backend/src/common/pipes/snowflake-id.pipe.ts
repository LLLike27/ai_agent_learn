import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';

/**
 * 雪花 ID 入参校验
 *
 * <p>主键是 19 位 bigint，超出 `Number.MAX_SAFE_INTEGER`，全程以字符串传递，
 * 不能用 `ParseIntPipe`（会丢精度）。</p>
 *
 * <p>不校验时，`/roles/page`、`/roles/abc` 这类非 ID 路径会落到 `@Get(':id')`，
 * 非法值直接进 SQL 触发 Postgres `22P02 invalid input syntax for type bigint`，
 * 最终被兜成 500 Internal Server Error。这里前置拦成 400 并给出明确提示。</p>
 */
@Injectable()
export class SnowflakeIdPipe implements PipeTransform<string, string> {
  /** 雪花 ID 为纯数字，最长 20 位（预留前导与未来扩展） */
  private static readonly PATTERN = /^\d{1,20}$/;

  transform(value: string): string {
    if (!SnowflakeIdPipe.PATTERN.test(value)) {
      throw new BadRequestException(`ID 格式不正确：${value} 应为纯数字`);
    }
    return value;
  }
}
