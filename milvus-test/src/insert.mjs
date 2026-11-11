/**
 * =========================================
 * insert.mjs —— Milvus 创建集合并插入数据示例
 * =========================================
 * 本脚本演示 RAG 应用中最常见的一套初始化流程：
 *   1. 连接 Milvus
 *   2. 创建 Collection（类似建表）
 *   3. 创建向量索引
 *   4. 加载集合到内存
 *   5. 准备模拟日记数据
 *   6. 用 Embedding 模型把文本转成向量
 *   7. 把"文本 + 向量 + 元数据"一起插入 Milvus
 */

// 加载 .env 环境变量（如 OPENAI_API_KEY、EMBEDDINGS_MODEL_NAME 等）
import "dotenv/config";

// 导入 Milvus SDK：客户端、字段类型枚举、相似度度量枚举、索引类型枚举
import {
    MilvusClient,
    DataType,
    MetricType,
    IndexType
} from '@zilliz/milvus2-sdk-node';

// 导入 LangChain 的 OpenAI Embedding（把文本转成向量）
import { OpenAIEmbeddings } from "@langchain/openai";

/**
 * 集合名称（类似 MySQL 的表名）
 */
const COLLECTION_NAME = 'ai_diary';

/**
 * 向量维度
 * 必须和 Embedding 模型输出维度一致，
 * 这里 OpenAI embedding 模型输出 1024 维
 */
const VECTOR_DIM = 1024;

/**
 * 初始化 Embedding（嵌入）模型
 * - apiKey:         从 .env 读取 OpenAI API Key
 * - model:          embedding 模型名称
 * - configuration:  传入 OpenAI 兼容的接口地址（支持第三方代理）
 * - dimensions:     期望输出的向量维度
 */
const embeddings = new OpenAIEmbeddings({
    apiKey: process.env.EMBEDDINGS_API_KEY,
    model: process.env.EMBEDDINGS_MODEL_NAME,

    configuration: {
        // OpenAI兼容接口地址
        baseURL: process.env.EMBEDDINGS_BASE_URL
    },

    // 输出1024维向量
    dimensions: VECTOR_DIM
});

/**
 * 连接 Milvus
 * 默认端口:
 * gRPC : 19530（SDK 默认走 gRPC）
 * HTTP : 9091
 */
const client = new MilvusClient({
    address: 'localhost:19530'
});

/**
 * 文本转向量
 * @param {string} text 原始文本
 * @returns {Promise<number[]>} 文本对应的向量数组
 */
async function getEmbedding(text) {
    const result = await embeddings.embedQuery(text);
    return result;
}

/**
 * 程序入口：执行建集合、建索引、加载、插数的完整流程
 */
async function main() {
    try {

        /**
         * =========================
         * 1. 连接 Milvus
         * =========================
         */
        console.log('Connecting to Milvus...');
        // 等待底层连接建立完成
        await client.connectPromise;
        console.log('✓ Connected\n');


        /**
         * =========================
         * 2. 创建 Collection
         * =========================
         *
         * 类似:
         * CREATE TABLE ai_diary (...)
         */
        console.log('Creating collection...');

        // 通过 fields 数组定义集合的字段结构
        await client.createCollection({
            collection_name: COLLECTION_NAME,

            fields: [

                /**
                 * 主键字段
                 * 用字符串类型，便于传入日记 id
                 */
                {
                    name: 'id',
                    data_type: DataType.VarChar,   // 变长字符串类型
                    max_length: 50,                // 最大长度 50
                    is_primary_key: true           // 指定为主键
                },

                /**
                 * 向量字段
                 * FloatVector：浮点数向量类型，dim 为维度
                 */
                {
                    name: 'vector',
                    data_type: DataType.FloatVector,
                    dim: VECTOR_DIM
                },

                /**
                 * 日记内容（文本正文）
                 */
                {
                    name: 'content',
                    data_type: DataType.VarChar,
                    max_length: 5000
                },

                /**
                 * 日期（用字符串存储，而非时间类型）
                 */
                {
                    name: 'date',
                    data_type: DataType.VarChar,
                    max_length: 50
                },

                /**
                 * 心情（用于后续按字段过滤查询）
                 */
                {
                    name: 'mood',
                    data_type: DataType.VarChar,
                    max_length: 50
                },

                /**
                 * 标签数组
                 *
                 * Array 类型：元素类型为字符串
                 * 示例:
                 * ["工作","学习"]
                 */
                {
                    name: 'tags',
                    data_type: DataType.Array,

                    element_type: DataType.VarChar,  // 数组元素的类型

                    // 最多10个标签
                    max_capacity: 10,

                    // 每个标签最大长度
                    max_length: 50
                }
            ]
        });

        console.log('Collection created');


        /**
         * =========================
         * 3. 创建向量索引
         * =========================
         *
         * 没有索引:
         *   搜索引擎需要全表扫描，速度慢
         *
         * 有索引:
         *   ANN 近似最近邻搜索，速度快很多
         */
        console.log('\nCreating index...');

        await client.createIndex({
            // 指定为哪个集合建索引
            collection_name: COLLECTION_NAME,

            // 对哪个字段建索引（向量字段）
            field_name: 'vector',

            /**
             * IVF_FLAT:
             * 常见索引类型，先聚类再在最近的桶内暴力搜索
             */
            index_type: IndexType.IVF_FLAT,

            /**
             * COSINE:
             * 用余弦相似度衡量两个向量有多像
             */
            metric_type: MetricType.COSINE,

            /**
             * 该索引的参数配置
             */
            params: {
                nlist: 1024   // 聚类中心数量，越大召回越准、建索引越慢
            }
        });

        console.log('Index created');


        /**
         * =========================
         * 4. 加载 Collection
         * =========================
         *
         * 只有把集合加载到内存，
         * 后续才能进行向量搜索
         */
        console.log('\nLoading collection...');

        await client.loadCollection({
            collection_name: COLLECTION_NAME
        });

        console.log('Collection loaded');


        /**
         * =========================
         * 5. 模拟日记数据
         * =========================
         * 构造 5 条测试用日记，每条包含：
         * id、正文内容、日期、心情、标签
         */
        console.log('\nInserting diary entries...');

        const diaryContents = [
            {
                id: 'diary_001',
                content: '今天天气很好，去公园散步了，心情愉快。',
                date: '2026-01-10',
                mood: 'happy',
                tags: ['生活', '散步']
            },
            {
                id: 'diary_002',
                content: '今天工作很忙，完成了一个重要项目。',
                date: '2026-01-11',
                mood: 'excited',
                tags: ['工作', '成就']
            },
            {
                id: 'diary_003',
                content: '周末和朋友去爬山。',
                date: '2026-01-12',
                mood: 'relaxed',
                tags: ['户外', '朋友']
            },
            {
                id: 'diary_004',
                content: '今天学习了 Milvus 向量数据库。',
                date: '2026-01-12',
                mood: 'curious',
                tags: ['学习', '技术']
            },
            {
                id: 'diary_005',
                content: '晚上做了一顿丰盛晚餐。',
                date: '2026-01-13',
                mood: 'proud',
                tags: ['美食', '家庭']
            }
        ];


        /**
         * =========================
         * 6. 生成 Embedding
         * =========================
         *
         * 将原始文本：
         *
         * "今天学习了 Milvus"
         *
         * =>
         *
         * [0.124,-0.876,0.321...]  （一串数字向量）
         *
         * 使用 Promise.all 并发为每条日记生成向量，
         * 并通过展开运算符 ...diary 把原字段与新向量合并
         */
        console.log('Generating embeddings...');

        const diaryData = await Promise.all(
            diaryContents.map(async (diary) => ({
                ...diary,

                /**
                 * 调用 Embedding 模型生成当前日记的向量，
                 * 挂在新增的 vector 字段上
                 */
                vector: await getEmbedding(diary.content)
            }))
        );


        /**
         * =========================
         * 7. 插入数据
         * =========================
         * 将带向量与元数据的数据一次性写入集合
         */
        const insertResult = await client.insert({
            collection_name: COLLECTION_NAME,
            data: diaryData
        });

        // insert_cnt 表示成功插入的记录数
        console.log(
            `✓ Inserted ${insertResult.insert_cnt} records\n`
        );

    } catch (error) {

        /**
         * 错误处理：
         * 统一捕获异常并打印错误信息
         */
        console.error('Error:', error.message);
    }
}

// 执行入口
main();