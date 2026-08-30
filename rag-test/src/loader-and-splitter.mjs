/**
 * 网页加载器 + 递归字符切分器演示
 * 功能：使用 CheerioWebBaseLoader 抓取掘金文章网页内容，
 * 再用 RecursiveCharacterTextSplitter 按中文标点递归切分为多个块
 */

// 加载 .env 环境变量（含 API Key 等配置）
import "dotenv/config";
// 引入 cheerio（网页 DOM 解析库，CheerioWebBaseLoader 的底层依赖）
import "cheerio";
// 网页加载器：通过 Cheerio 从 URL 抓取并解析网页正文
import { CheerioWebBaseLoader } from "@langchain/community/document_loaders/web/cheerio";
// 递归字符切分器：按一组分隔符递归地把长文本切成块
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";

// 创建网页加载器：抓取指定的掘金文章，只选取 class 为 .main-area p 的段落元素
const cheerioLoader = new CheerioWebBaseLoader(
  "https://juejin.cn/post/7233327509919547452",
  {
    selector: '.main-area p'
  }
);

// 执行加载，返回 Document 列表（这里只取正文段落文本）
const documents = await cheerioLoader.load();

// 创建递归字符切分器：按中文标点（句号、感叹号、问号）递归切分文本
const textSplitter = new RecursiveCharacterTextSplitter({
  chunkSize: 400,  // 每个分块的字符数
  chunkOverlap: 50,  // 分块之间的重叠字符数
  separators: ["。", "！", "？"],  // 分割符，优先使用段落分隔
});

// 执行切分：把加载到的网页文档切成多个小块，便于后续向量化
const splitDocuments = await textSplitter.splitDocuments(documents);

// console.log(documents);
console.log(splitDocuments);

