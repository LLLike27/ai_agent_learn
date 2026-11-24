import SnowflakeIdModule from 'snowflake-id';

// snowflake-id 是 babel 编译的 CJS 包（exports.default = Snowflake），
// Node 原生 ESM 下 default import 拿到的是整个 module.exports 对象，
// 真正的构造函数在 .default 上；bundler（__esModule 展开）加载时则直接是构造函数。
const SnowflakeId = SnowflakeIdModule.default ?? SnowflakeIdModule;

const snowflake = new SnowflakeId({
  mid: Number(process.env.SNOWFLAKE_WORKER_ID ?? 1),
  offset: Number(process.env.SNOWFLAKE_OFFSET ?? 1704067200000),
});

/** 生成雪花 ID（string），对应 Java long / Postgres BIGINT */
export function nextSnowflakeId(): string {
  return snowflake.generate();
}
