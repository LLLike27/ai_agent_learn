/**
 * =========================================
 * delete.mjs —— Milvus 删除数据示例
 * =========================================
 * 本脚本演示在 Milvus 向量数据库中删除数据的三种方式：
 *   1. 按主键精确删除单条数据
 *   2. 按主键批量删除多条数据
 *   3. 按字段条件（filter 表达式）删除
 *
 * 对应关系（类比 MySQL）：
 *   - DELETE FROM ai_diary WHERE id = 'xxx'          （单条）
 *   - DELETE FROM ai_diary WHERE id IN ('a','b')     （批量）
 *   - DELETE FROM ai_diary WHERE mood = 'sad'        （条件）
 */

// 加载 .env 环境变量（如 OPENAI_API_KEY 等）
import "dotenv/config";

// 导入 Milvus SDK 的客户端
import { MilvusClient } from '@zilliz/milvus2-sdk-node';

/**
 * 集合名称（类似 MySQL 的表名）
 * 需要与 insert.mjs 中创建时的名称保持一致
 */
const COLLECTION_NAME = 'ai_diary';

/**
 * 连接 Milvus 服务
 * address: Milvus 的 gRPC 端口地址（默认 19530）
 */
const client = new MilvusClient({
  address: 'localhost:19530'
});

/**
 * 程序入口：依次执行单条删除、批量删除、条件删除
 */
async function main() {
  try {
    console.log('Connecting to Milvus...');
    // 等待连接成功（返回 Promise，await 等待建立连接）
    await client.connectPromise;
    console.log('✓ Connected\n');

    // ============ 方式一：删除单条数据 ============
    console.log('Deleting diary entry...');
    // 要删除的记录主键
    const deleteId = 'diary_005';

    // 调用 delete 接口删除
    // filter 是 Milvus 的过滤表达式，这里用了等值匹配
    const result = await client.delete({
      collection_name: COLLECTION_NAME,
      filter: `id == "${deleteId}"`
    });

    // delete_cnt 表示实际删除的记录数
    console.log(`✓ Deleted ${result.delete_cnt} record(s)`);
    console.log(`  ID: ${deleteId}\n`);

    // ============ 方式二：批量删除多条数据 ============
    console.log('Batch deleting diary entries...');
    // 待删除的主键列表
    const deleteIds = ['diary_002', 'diary_003'];
    // 将数组转换为 "一串带引号的 id，逗号分隔" 的字符串，
    // 用于构造 in 过滤表达式，例如 "diary_002", "diary_003"
    const idsStr = deleteIds.map(id => `"${id}"`).join(', ');

    // in 关键字表示"主键属于这个集合"
    const batchResult = await client.delete({
      collection_name: COLLECTION_NAME,
      filter: `id in [${idsStr}]`
    });

    console.log(`✓ Batch deleted ${batchResult.delete_cnt} record(s)`);
    console.log(`  IDs: ${deleteIds.join(', ')}\n`);

    // ============ 方式三：按条件删除数据 ============
    console.log('Deleting by condition...');
    // 直接按字段值过滤，删除所有 mood == "sad" 的记录
    const conditionResult = await client.delete({
      collection_name: COLLECTION_NAME,
      filter: `mood == "sad"`
    });

    console.log(`✓ Deleted ${conditionResult.delete_cnt} record(s) with mood="sad"\n`);

  } catch (error) {
    // 捕获并打印异常信息
    console.error('Error:', error.message);
  }
}

// 执行入口
main();