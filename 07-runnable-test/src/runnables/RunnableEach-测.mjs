import 'dotenv/config';
import { RunnableEach, RunnableLambda, RunnableSequence } from "@langchain/core/runnables";

const numberToString = RunnableLambda.from((input) => input + 1);
const addExclamation = RunnableLambda.from((input) => `${input * 2}!`);

const processItem = RunnableSequence.from([
  numberToString,
  addExclamation,
]);

// 使用 RunnableEach 对数组中的每个元素应用这个链
const chain = new RunnableEach({
  bound: processItem,
});

const input = [1, 2, 3, 4, 5];
const result = await chain.invoke(input);
console.log('输出:', result);