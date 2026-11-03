import 'dotenv/config';
import { RouterRunnable, RunnableLambda } from "@langchain/core/runnables";

// 创建两个简单的 RunnableLambda
const toUpperCase = RunnableLambda.from((text) => text.toUpperCase());
const reverseText = RunnableLambda.from((text) => text.split("").reverse().join(""));

// 创建 RouterRunnable，根据 key 选择要调用的 runnable
const router = new RouterRunnable({
  runnables: {
    toUpperCase,
    reverseText
  },
});

const safeRouter = RunnableLambda.from(async ({ key, input }) => {
  if (Object.hasOwn(router.runnables, key)) {
    return await router.invoke({ key, input });
  }

  return `未找到匹配的 runnable，输入为: ${input}`;
});


// 测试：调用 reverseText
const result1 = await safeRouter.invoke({ key: "reverseText", input: "Hello World" });
console.log('reverseText 结果:', result1);

// 测试：调用 toUpperCase
const result2 = await safeRouter.invoke({ key: "toUpperCase", input: "Hello World" });
console.log('toUpperCase 结果:', result2);

// 测试：调用未定义的 key
const result3 = await safeRouter.invoke({ key: "nonExistentKey", input: "Hello World" });
console.log('nonExistentKey 结果:', result3);