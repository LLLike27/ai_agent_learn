/**
 * 字符文本切分器（CharacterTextSplitter）+ tiktoken 分词计数演示
 * 功能：将一段日志文本按行切分为多个块（chunk），
 * 并统计每个块的字符数和 token 数，观察切分与分词的效果
 */

// 加载 .env 环境变量（此处演示，实际本文件未用到）
import "dotenv/config";
// 引入 cheerio（本文件未使用，仅作演示导入）
import "cheerio";
// 字符切分器：按固定字符数把文本切成多个块
import { CharacterTextSplitter } from "@langchain/textsplitters";
// 文档模型：把待切分的文本包装成 Document 对象
import { Document } from "@langchain/core/documents";
// 获取 tiktoken 编码器，用于统计 token 数量
import { getEncoding } from "js-tiktoken";

// 创建一条模拟的应用日志文本，作为待切分的样本数据
const logDocument = new Document({
    pageContent: `[2024-01-15 10:00:00] INFO: Application started
[2024-01-15 10:00:05] DEBUG: Loading configuration file
[2024-01-15 10:00:10] INFO: Database connection established
[2024-01-15 10:00:15] WARNING: Rate limit approaching
[2024-01-15 10:00:20] ERROR: Failed to process request
[2024-01-15 10:00:25] INFO: Retrying operation
[2024-01-15 10:00:30] SUCCESS: Operation completed
[2026-01-10 14:30:00] INFO: 系统开始执行大规模数据迁移任务，本次迁移涉及核心业务数据库中的用户表、订单表、商品库存表、物流信息表、支付记录表、评论数据表等共计十二个关键业务表，预计处理数据量约500万条记录，数据总大小预估为280GB，迁移过程将采用分批次增量更新策略以减少对生产环境的影响，同时启用双写机制确保数据一致性，任务预计总耗时约3小时15分钟，迁移完成后将自动触发全面的数据一致性校验流程以及性能基准测试，请相关运维人员和DBA团队密切关注系统资源使用情况、网络带宽占用率以及任务执行进度，如遇异常情况请立即启动应急预案并通知技术负责人
`
});

// 创建字符切分器：按换行符切分，目标块大小 200 字符，块间重叠 20 字符
const logTextSplitter = new CharacterTextSplitter({
    separator: '\n',
    chunkSize: 200,
    chunkOverlap: 20
});

// 执行切分：将单个文档切分为多个子文档（块）
const splitDocuments = await logTextSplitter.splitDocuments([logDocument]);

// console.log(splitDocuments);

// 获取 cl100k_base 编码器（GPT-4 等模型使用的 BPE 编码），用于统计 token 数
const enc = getEncoding("cl100k_base");
// 遍历每个切分后的块，打印内容、字符数和 token 数
splitDocuments.forEach(document => {
    console.log(document);
    console.log('character length:', document.pageContent.length);
    console.log('token length:', enc.encode(document.pageContent).length);
});


