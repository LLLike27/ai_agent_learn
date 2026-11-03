/**
 * 文件：test/smart-import.mjs
 * 演示：用 withStructuredOutput() 从一段自然语言文本中批量提取结构化信息，再写入 MySQL。
 * 流程：定义好友信息的数组 schema -> 让模型输出结构化数组 -> 批量 INSERT 到 friends 表。
 * 前置：需先运行 test/create-table.mjs 创建 hello 库和 friends 表。
 */
import 'dotenv/config'; // 加载 .env 环境变量
import { ChatOpenAI } from '@langchain/openai'; // LangChain 大模型客户端
import { z } from 'zod'; // 数据校验库，用于声明输出结构
import mysql from 'mysql2/promise'; // MySQL 驱动（Promise 版）

// 初始化模型
const model = new ChatOpenAI({
  modelName: process.env.OPENAI_MODEL_NAME1, // 模型名称，从 .env 读取
  apiKey: process.env.OPENAI_API_KEY1, // API 密钥，从 .env 读取
  temperature: 0, // 温度 0，提取结果更稳定
  configuration: {
    baseURL: process.env.OPENAI_BASE_URL1, // 自定义接口地址
  },
});

// 定义单个好友信息的 zod schema，匹配 friends 表结构
const friendSchema = z.object({
  name: z.string().describe('姓名'),
  gender: z.string().describe('性别（男/女）'),
  birth_date: z.string().describe('出生日期，格式：YYYY-MM-DD，如果无法确定具体日期，根据年龄估算'),
  company: z.string().nullable().describe('公司名称，如果没有则返回 null'), // nullable：允许值为 null
  title: z.string().nullable().describe('职位/头衔，如果没有则返回 null'),
  phone: z.string().nullable().describe('手机号，如果没有则返回 null'),
  wechat: z.string().nullable().describe('微信号，如果没有则返回 null'),
});

// 定义批量好友信息的 schema（数组）：模型必须返回一个对象数组
const friendsArraySchema = z.array(friendSchema).describe('好友信息数组');

// 使用 withStructuredOutput 方法：基于数组 schema 生成"结构化输出"模型
const structuredModel = model.withStructuredOutput(friendsArraySchema);

// 数据库连接配置（本机 MySQL）
const connectionConfig = {
  host: 'localhost', // 数据库地址
  port: 3306, // 端口
  user: 'root', // 用户名
  password: '123456', // 密码
  multipleStatements: true, // 允许一条 query 执行多条 SQL
};

// 核心函数：从文本提取好友信息并批量插入数据库
async function extractAndInsert(text) { // 入参：要解析的自然语言文本
  const connection = await mysql.createConnection(connectionConfig); // 建立数据库连接

  try {
    // 切换到 hello 数据库
    await connection.query(`USE hello;`);

    // 使用 AI 提取结构化信息：构造提示词，要求模型返回好友信息数组
    console.log('🤔 正在从文本中提取信息...\n');
    const prompt = `请从以下文本中提取所有好友信息，文本中可能包含一个或多个人的信息。请将每个人的信息分别提取出来，返回一个数组。

${text}

要求：
1. 如果文本中包含多个人，请为每个人创建一个对象
2. 每个对象包含以下字段：
   - 姓名：提取文本中的人名
   - 性别：提取性别信息（男/女）
   - 出生日期：如果能找到具体日期最好，否则根据年龄描述估算（格式：YYYY-MM-DD）
   - 公司：提取公司名称
   - 职位：提取职位/头衔信息
   - 手机号：提取手机号码
   - 微信号：提取微信号
3. 如果某个字段在文本中找不到，请返回 null
4. 返回格式必须是一个数组，即使只有一个人也要放在数组中`;

    const results = await structuredModel.invoke(prompt); // 调用模型，返回已解析好的好友对象数组

    console.log(`✅ 提取到 ${results.length} 条结构化信息:`);
    console.log(JSON.stringify(results, null, 2));
    console.log('');

    if (results.length === 0) { // 没有提取到任何信息
      console.log('⚠️  没有提取到任何信息');
      return { count: 0, insertIds: [] }; // 返回空结果
    }

    // 批量插入数据库：使用 VALUES ? 批量占位符（二维数组）
    const insertSql = `
      INSERT INTO friends (
        name,
        gender,
        birth_date,
        company,
        title,
        phone,
        wechat
      ) VALUES ?;
    `;

    // 把每个好友对象转成一行数组（字段顺序与 SQL 列一一对应）
    const values = results.map((result) => [
      result.name,
      result.gender,
      result.birth_date || null, // 空日期补为 null
      result.company,
      result.title,
      result.phone,
      result.wechat,
    ]);

    const [insertResult] = await connection.query(insertSql, [values]); // 执行批量插入
    console.log(`✅ 成功批量插入 ${insertResult.affectedRows} 条数据`);
    console.log(`   插入的ID范围：${insertResult.insertId} - ${insertResult.insertId + insertResult.affectedRows - 1}`);

    return { // 返回统计信息：条数与生成的 id 列表
      count: insertResult.affectedRows,
      insertIds: Array.from({ length: insertResult.affectedRows }, (_, i) => insertResult.insertId + i),
    };
  } catch (err) {
    console.error('❌ 执行出错：', err);
    throw err; // 向上抛出，交由调用方处理
  } finally {
    await connection.end(); // 无论成功失败都关闭连接
  }
}

// 主函数：用一段示例文本跑一遍"提取 + 入库"流程
async function main() {
  // 示例文本（包含多个人的信息）
  const sampleText = `我最近认识了几个新朋友。第一个是张总，女的，看起来30出头，在腾讯做技术总监，手机13800138000，微信是zhangzong2024。第二个是李工，男，大概28岁，在阿里云做架构师，电话15900159000，微信号lee_arch。还有一个是陈经理，女，35岁左右，在美团做产品经理，手机号是18800188000，微信chenpm2024。`;

  console.log('📝 输入文本:');
  console.log(sampleText);
  console.log('');

  try {
    const result = await extractAndInsert(sampleText); // 执行提取与入库
    console.log(`\n🎉 处理完成！成功插入 ${result.count} 条记录`);
    console.log(`   插入的ID：${result.insertIds.join(', ')}`);
  } catch (error) {
    console.error('❌ 处理失败：', error.message);
    process.exit(1); // 失败则退出进程
  }
}

main(); // 执行主函数
