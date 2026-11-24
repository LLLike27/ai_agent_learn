declare module 'snowflake-id' {
  interface SnowflakeIdOptions {
    /** 机器 ID（0–1023），分布式部署时各实例需唯一 */
    mid?: number;
    /** 纪元偏移（毫秒），会从当前时间中减去 */
    offset?: number;
  }

  class SnowflakeId {
    constructor(options?: SnowflakeIdOptions);
    /** 生成雪花 ID 字符串（JS number 无法安全表示 64 位整数） */
    generate(): string;
  }

  /**
   * default import 的实际形态取决于加载方式：
   * - Node 原生 ESM 加载该 CJS 包：得到 module.exports 整体（{ default: SnowflakeId }）；
   * - bundler 互操作（__esModule 展开）：直接得到构造函数。
   */
  type SnowflakeIdModule = typeof SnowflakeId & { default?: typeof SnowflakeId };

  const snowflakeIdModule: SnowflakeIdModule;
  export default snowflakeIdModule;
}
