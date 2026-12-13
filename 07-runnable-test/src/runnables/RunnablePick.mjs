import 'dotenv/config';
import { RunnablePick, RunnableSequence } from "@langchain/core/runnables";
// 字段提取器 RunnablePick
const inputData = {
  name: "神光",
  age: 30,
  city: "北京",
  country: "中国",
  email: "shenguang@example.com",
  phone: "+86-13800138000",
};

const chain = RunnableSequence.from([
  (input) => ({
    ...input,
    fullInfo: `${input.name}，${input.age}岁，来自${input.city}`,
  }),
  new RunnablePick(["name", "age", "fullInfo"]),
]);

const result = await chain.invoke(inputData);
console.log(result);
