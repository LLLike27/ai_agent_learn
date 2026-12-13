import "dotenv/config";
import { Document } from "@langchain/core/documents";
import { DashScopeRerank } from "./dashscope-rerank.mjs";

async function main() {
    console.log("[1] 开始执行");

    const apiKey = process.env.OPENAI_API_KEY;

    console.log("[2] API Key 是否存在：", !!apiKey);

    const compressor = new DashScopeRerank({
        apiKey,
        topN: 3,
    });

    console.log("[3] Rerank 实例创建成功");

    const query = "什么是文本排序模型";

    const docs = [
        new Document({
            pageContent: "预训练语言模型的发展给文本排序模型带来了新的进展",
        }),
        new Document({
            pageContent: "量子计算是计算科学的一个前沿领域",
        }),
        new Document({
            pageContent: "文本排序模型广泛用于搜索引擎和推荐系统中…",
        }),
    ];

    console.log("[4] 开始调用 compressDocuments");

    const ranked = await compressor.compressDocuments(docs, query);

    console.log("[5] API 请求成功");

    for (const d of ranked) {
        console.log("-", d.pageContent);
    }
}

main().catch(console.error);