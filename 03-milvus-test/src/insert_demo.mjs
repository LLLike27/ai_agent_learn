import "dotenv/config";
import { MilvusClient, DataType, MetricType, IndexType } from '@zilliz/milvus2-sdk-node';
import { OpenAIEmbeddings } from "@langchain/openai";

const COLLECTION_NAME = 'ai_diary_demo111';
const VECTOR_DIM = 1024;

const embeddings = new OpenAIEmbeddings({
    apiKey: process.env.EMBEDDINGS_API_KEY,
    model: process.env.EMBEDDINGS_MODEL_NAME,
    configuration: {
        baseURL: process.env.EMBEDDINGS_BASE_URL
    },
    dimensions: VECTOR_DIM
});

const client = new MilvusClient({
    address: 'localhost:19530'
});

// 文本转向量
async function textToVector(text) {
    const vector = await embeddings.embedQuery(text);
    return vector;
}

async function main() {
    try {
        // 1.连接Milvus
        await client.connectPromise;

        // 2.创建集合
        const collectionParams = {
            collection_name: COLLECTION_NAME,
            fields: [
                {
                    name: 'id',
                    data_type: DataType.VarChar,   // 变长字符串类型
                    max_length: 50,                // 最大长度 50
                    is_primary_key: true           // 指定为主键
                },
                {
                    name: 'content',
                    data_type: DataType.VarChar,
                    max_length: 5000
                },
                {
                    name: 'vector',
                    data_type: DataType.FloatVector,
                    dim: VECTOR_DIM
                },
            ]
        };
        await client.createCollection(collectionParams);

        // 3.创建向量索引
        const indexParams = {
            collection_name: COLLECTION_NAME,
            field_name: 'vector',
            index_type: IndexType.IVF_FLAT,
            metric_type: MetricType.COSINE,
            params: { nlist: 1024 }
        };
        await client.createIndex(indexParams);

        // 4.加载集合
        await client.loadCollection({ collection_name: COLLECTION_NAME });

        // 5.模拟日记数据
        const diaryEntries = [
            {
                id: 1,
                content: '今天我去了公园，天气很好，心情也不错。',
            },
            {
                id: 2,
                content: '昨晚我看了一部电影，剧情非常感人。',
            },
            {
                id: 3,
                content: '最近工作压力很大，需要好好放松一下。',
            }
        ]
        // 6.将日记数据转为向量并插入Milvus
        for (const entry of diaryEntries) {
            const vector = await textToVector(entry.content);
            const insertData = {
                collection_name: COLLECTION_NAME,
                fields_data: [
                    { id: entry.id, content: entry.content, vector: vector }
                ]
            };
            await client.insert(insertData);
        }

    } catch (error) {
        console.error('Error:', error);
    }

}
main()