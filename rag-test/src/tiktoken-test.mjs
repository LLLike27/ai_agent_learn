/**
 * tiktoken 编码名称与 token 计数演示
 * 功能：展示如何根据模型名称获取编码名称，
 * 以及对比中英文文本在 cl100k_base 编码下的 token 数量差异
 */

// 导入 tiktoken 工具函数：getEncoding（获取编码器）、getEncodingNameForModel（查询模型对应的编码名称）
import { getEncoding, getEncodingNameForModel } from "js-tiktoken";

// 指定模型名称，查询其使用的编码名称（如 gpt-4 使用 cl100k_base）
const modelName = "gpt-4";
const encodingName = getEncodingNameForModel(modelName);
console.log(encodingName);

// 获取 cl100k_base 编码器（GPT-4 / GPT-3.5-turbo 等模型使用的 BPE 编码）
const enc = getEncoding("cl100k_base");
// 演示英文单词的 token 数：单个单词 "apple" 通常占 1 个 token
console.log('apple', enc.encode("apple").length);
// 复合词 "pineapple" 可能被拆分为多个 token
console.log('pineapple', enc.encode("pineapple").length);
// 演示中文文本的 token 数：中文字符通常每个字符会被编码为多个 token
console.log('苹果', enc.encode("苹果").length);
console.log('吃饭', enc.encode("吃饭").length);
console.log('一二三', enc.encode("一二三").length);
