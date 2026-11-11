/**
 * =========================================
 * ebook-writer.mjs —— 电子书入库（RAG 数据准备）示例
 * =========================================
 * 本脚本演示如何把一本 EPUB 电子书（《天龙八部》）写入 Milvus：
 *   1. 连接 Milvus，创建/获取集合并建立向量索引
 *   2. 用 EPubLoader 加载 EPUB 文件，按章节拆分
 *   3. 用 RecursiveCharacterTextSplitter 把每章二次拆分成小片段
 *   4. 为每个片段生成向量（Embedding），并带上元数据批量插入 Milvus
 * 这是 RAG 应用的"数据准备/入库"环节，为后续检索（ebook-query.mjs）提供数据。
 */

// 加载 .env 环境变量（如 OPENAI_API_KEY 等）
import "dotenv/config";
// 导入 path 模块的 parse：从文件路径中提取文件名/扩展名
import { parse } from 'path';
// 导入 Milvus SDK：客户端、字段类型、相似度度量、索引类型等枚举
import { MilvusClient, DataType, MetricType, IndexType } from '@zilliz/milvus2-sdk-node';
// 导入 LangChain 的 OpenAI Embedding 模型（把文本转成向量）
import { OpenAIEmbeddings } from "@langchain/openai";
// 导入 EPubLoader：加载 EPUB 电子书文件为文档
import { EPubLoader } from "@langchain/community/document_loaders/fs/epub";
// 导入文本拆分器：把长文本按语义递归拆成小片段
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";

/**
 * 集合名称（类似 MySQL 的表名）
 * 检索时（ebook-query.mjs / ebook-reader-rag.mjs）需保持一致
 */
const COLLECTION_NAME = 'ebook_collection';

/**
 * 向量维度，与 Embedding 模型输出维度一致（1024 维）
 */
const VECTOR_DIM = 1024;

// 拆分片段的目标长度：500 个字符
const CHUNK_SIZE = 500; // 拆分到 500 个字符
// 待处理的 EPUB 电子书文件路径
const EPUB_FILE = './天龙八部.epub';

// 从文件名提取书名（去掉扩展名）
const BOOK_NAME = parse(EPUB_FILE).name;

// 初始化 Embeddings 模型（把文本转成向量）
const embeddings = new OpenAIEmbeddings({
    apiKey: process.env.EMBEDDINGS_API_KEY,
    model: process.env.EMBEDDINGS_MODEL_NAME,
    configuration: {
        baseURL: process.env.EMBEDDINGS_BASE_URL
    },
    dimensions: VECTOR_DIM
});

// 初始化 Milvus 客户端（gRPC 默认端口 19530）
const client = new MilvusClient({
    address: 'localhost:19530'
});

/**
 * 获取文本的向量嵌入
 * @param {string} text 待编码文本
 * @returns {Promise<number[]>} 文本向量
 */
async function getEmbedding(text) {
    const result = await embeddings.embedQuery(text);
    return result;
}

/**
 * 创建或获取集合（类似 MySQL 的 CREATE TABLE IF NOT EXISTS）
 * 步骤：检查集合是否存在 -> 不存在则创建 -> 建索引 -> 加载到内存
 */
async function ensureCollection(bookId) {
    try {
        // 检查集合是否已存在
        const hasCollection = await client.hasCollection({
            collection_name: COLLECTION_NAME
        });

        // 集合不存在时，执行创建流程
        if (!hasCollection.value) {
            console.log('创建集合...');
            // 定义字段结构：主键(VarChar)、书籍ID、书名、章节号、片段索引、正文、向量
            await client.createCollection({
                collection_name: COLLECTION_NAME,
                fields: [
                    { name: 'id', data_type: DataType.VarChar, max_length: 100, is_primary_key: true },
                    { name: 'book_id', data_type: DataType.VarChar, max_length: 100 },
                    { name: 'book_name', data_type: DataType.VarChar, max_length: 200 },
                    { name: 'chapter_num', data_type: DataType.Int32 },
                    { name: 'index', data_type: DataType.Int32 },
                    { name: 'content', data_type: DataType.VarChar, max_length: 10000 },
                    { name: 'vector', data_type: DataType.FloatVector, dim: VECTOR_DIM }
                ]
            });
            console.log('✓ 集合创建成功');

            // 创建向量索引（提高搜索速度）
            console.log('创建索引...');
            await client.createIndex({
                collection_name: COLLECTION_NAME,
                field_name: 'vector',           // 对向量字段建索引
                index_type: IndexType.IVF_FLAT, // IVF_FLAT 先聚类再在桶内暴力搜索
                metric_type: MetricType.COSINE, // 余弦相似度
                params: { nlist: 1024 }          // 聚类中心数量
            });
            console.log('✓ 索引创建成功');
        }

        // 确保集合已加载到内存（只有加载后才能搜索）
        try {
            await client.loadCollection({ collection_name: COLLECTION_NAME });
            console.log('✓ 集合已加载');
        } catch (error) {
            console.log('✓ 集合已处于加载状态');
        }

    } catch (error) {
        console.error('创建集合时出错:', error.message);
        throw error;
    }
}

/**
 * 将文档块批量插入到 Milvus（流式处理）
 * 对每个片段：生成向量 -> 构建记录 -> 批量插入
 * @param {string[]} chunks 文本片段数组
 * @param {string} bookId 书籍 ID
 * @param {number} chapterNum 章节号
 * @returns {Promise<number>} 成功插入的记录数
 */
async function insertChunksBatch(chunks, bookId, chapterNum) {
    try {
        if (chunks.length === 0) {
            return 0;
        }

        // 为每个文档块生成向量并构建插入数据
        const insertData = await Promise.all(
            chunks.map(async (chunk, chunkIndex) => {
                // 调用 Embedding 模型生成当前片段的向量
                const vector = await getEmbedding(chunk);
                // 手动生成 ID 格式：bookId_chapterNum_chunkIndex（确保唯一性）
                return {
                    id: `${bookId}_${chapterNum}_${chunkIndex}`,
                    book_id: bookId,
                    book_name: BOOK_NAME,
                    chapter_num: chapterNum,
                    index: chunkIndex,
                    content: chunk,
                    vector: vector
                };
            })
        );

        // 批量写入 Milvus（用 upsert：主键已存在则覆盖，不存在则新增）
        // 因为 id 是确定性的（bookId_chapterNum_chunkIndex），
        // 中途崩溃后重跑会覆盖同 ID 记录，不会产生重复数据，天然幂等
        const upsertResult = await client.upsert({
            collection_name: COLLECTION_NAME,
            data: insertData
        });

        // upsert_cnt 表示实际写入的记录数
        return Number(upsertResult.upsert_cnt) || 0;
    } catch (error) {
        console.error(`插入章节 ${chapterNum} 的数据时出错:`, error.message);
        console.error('错误详情:', error);
        throw error;
    }
}

/**
 * 加载 EPUB 文件并进行流式处理（边处理边插入）
 * 流程：按章节加载 -> 每章二次拆分片段 -> 每批片段生成向量并插入
 * 这种流式方式避免了一次性加载全部内容到内存
 * @param {string} bookId 书籍 ID
 * @returns {Promise<number>} 总共插入的记录数
 */
async function loadAndProcessEPubStreaming(bookId) {
    try {
        console.log(`\n开始加载 EPUB 文件: ${EPUB_FILE}`);

        // 使用 EPubLoader 加载文件，按章节拆分（splitChapters: true）
        const loader = new EPubLoader(
            EPUB_FILE,
            {
                splitChapters: true,
            }
        );

        // 加载后每个 chapter 是一个独立的文档对象
        const documents = await loader.load();
        console.log(`✓ 加载完成，共 ${documents.length} 个章节\n`);

        // 创建文本拆分器，把每章内容递归拆成小片段
        // chunkSize: 目标片段大小（字符数）
        // chunkOverlap: 相邻片段之间重叠的字符数，保持上下文连贯性
        const textSplitter = new RecursiveCharacterTextSplitter({
            chunkSize: CHUNK_SIZE,
            chunkOverlap: 50, // 重叠 50 个字符，保持上下文连贯性
        });

        let totalInserted = 0;

        // 遍历每个章节，进行二次拆分并立即插入
        for (let chapterIndex = 0; chapterIndex < documents.length; chapterIndex++) {
            const chapter = documents[chapterIndex];
            const chapterContent = chapter.pageContent;

            console.log(`处理第 ${chapterIndex + 1}/${documents.length} 章...`);

            // 使用 splitter 进行二次拆分（把长章节拆成多个 500 字符的小片段）
            const chunks = await textSplitter.splitText(chapterContent);

            console.log(`  拆分为 ${chunks.length} 个片段`);

            if (chunks.length === 0) {
                console.log(`  跳过空章节\n`);
                continue;
            }

            console.log(`  生成向量并插入中...`);

            // 立即生成向量并插入该章节的所有片段（流式处理）
            const insertedCount = await insertChunksBatch(chunks, bookId, chapterIndex + 1);
            totalInserted += insertedCount;

            console.log(`  ✓ 已插入 ${insertedCount} 条记录（累计: ${totalInserted}）\n`);
        }

        console.log(`\n总共插入 ${totalInserted} 条记录\n`);
        return totalInserted;
    } catch (error) {
        console.error('加载 EPUB 文件时出错:', error.message);
        throw error;
    }
}

/**
 * 主函数：执行完整的电子书入库流程
 */
async function main() {
    try {
        console.log('='.repeat(80));
        console.log('电子书处理程序');
        console.log('='.repeat(80));

        // 1. 连接 Milvus
        console.log('\n连接 Milvus...');
        await client.connectPromise;
        console.log('✓ 已连接\n');

        // 设置 book_id（当前为 1，多本书可用不同 ID）
        const bookId = 1;

        // 2. 确保集合存在（不存在则创建并建索引）
        await ensureCollection(bookId);

        // 3. 加载和处理 EPUB 文件（流式处理，边处理边插入）
        await loadAndProcessEPubStreaming(bookId);

        console.log('='.repeat(80));
        console.log('处理完成！');
        console.log('='.repeat(80));

    } catch (error) {
        console.error('\n错误:', error.message);
        console.error(error.stack);
        process.exit(1);
    }
}

// 执行入口
main();
