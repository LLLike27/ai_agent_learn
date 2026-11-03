import 'dotenv/config';
import {
    RunnablePassthrough,
    RunnableSequence,
} from "@langchain/core/runnables";

const chain = RunnableSequence.from([
    // 第一步：将字符串转换成对象
    (input) => ({
        concept: input
    }),

    // 第二步：保留原始对象，并增加处理结果
    RunnablePassthrough.assign({
        original: new RunnablePassthrough(),

        processed: (obj) => ({
            concept: obj.concept,
            upper: obj.concept.toUpperCase(),
            length: obj.concept.length,
        })
    })
]);

const input = "abcdefg";

const result = await chain.invoke(input);

console.log(result);