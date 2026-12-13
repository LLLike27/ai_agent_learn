/**
 * 文件：stream/stream-normal.mjs
 * 演示：普通流式输出（无结构化）——用 model.stream() 逐块接收模型文本。
 * 思路：模型不是一次返回完整答案，而是切成多个 chunk 依次到达；每个 chunk 的
 *       chunk.content 只是一小段文本，需要手动拼接成完整内容（实时显示就用 process.stdout.write）。
 */
import 'dotenv/config'; // 加载 .env 环境变量
import { ChatOpenAI } from '@langchain/openai'; // LangChain 大模型客户端

const model = new ChatOpenAI({
    modelName: process.env.OPENAI_MODEL_NAME, // 模型名称，从 .env 读取
    apiKey: process.env.OPENAI_API_KEY, // API 密钥，从 .env 读取
    temperature: 0, // 温度 0，输出稳定
    configuration: {
        baseURL: process.env.OPENAI_BASE_URL, // 自定义接口地址
    },
});

const prompt = `详细介绍莫扎特的信息。`; // 输入问题

console.log("🌊 普通流式输出演示（无结构化）\n");

try {
    const stream = await model.stream(prompt); // stream()：发起流式请求，返回异步迭代器

    let fullContent = ''; // 用于累积拼接完整输出
    let chunkCount = 0; // 统计收到的数据块个数

    console.log("📡 接收流式数据:\n");

    // 逐个取流中的 chunk（AIMessageChunk），chunk.content 是这一小段的文本
    for await (const chunk of stream) {
        chunkCount++;
        const content = chunk.content; // 当前块的部分文本
        fullContent += content; // 累积到完整内容

        process.stdout.write(content); // 实时显示流式文本（不换行，模拟打字效果）
    }

    console.log(`\n\n✅ 共接收 ${chunkCount} 个数据块\n`);
    console.log(`📝 完整内容长度: ${fullContent.length} 字符`);

} catch (error) {
    console.error("\n❌ 错误:", error.message);
}
