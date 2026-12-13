/**
 * 混合检索：LLM 重写为 3 条多角度问句 → 每条问句分别 ES + Milvus → 两级 RRF 排名融合 → Rerank → LLM 作答。
 * LangGraph：START → query_augment → es_recall ∥ milvus_recall → merge → rerank → generate_answer → END。
 * RRF（Reciprocal Rank Fusion，Cormack et al. 2009）：score(d) = Σ_lists 1/(k + rank_i(d))。
 * 只按名次融合、不读原始分数 —— BM25 分数与向量相似度的量纲不同，本就不可直接相加；
 * 同一文档被多份列表命中时得分累加，天然给「双库共识 / 多问句共识」的文档升权。
 * 与 hybrid-retrieval.mjs（旧拼接去重策略）A/B 对比：两边设同一个 FIXED_AUGMENT_QUERIES 固定扩展问句
 * （见 query-augment.mjs），即可排除 LLM 改写随机性，只对比 merge 策略差异。
 */
import "dotenv/config";
import { Client } from "@elastic/elasticsearch";
import { Document } from "@langchain/core/documents";
import { ChatPromptTemplate } from "@langchain/core/prompts";
import { Milvus } from "@langchain/community/vectorstores/milvus";
import { ChatOpenAI, OpenAIEmbeddings } from "@langchain/openai";
import { Annotation, END, START, StateGraph } from "@langchain/langgraph";
import { DashScopeRerank } from "../rerank/dashscope-rerank.mjs";
import {
  augmentQuery,
  retrievalQueryStrings,
} from "./query-augment.mjs";

const INDEX = "life_notes";

const HybridRetrievalState = Annotation.Root({
  query: Annotation(),
  queryAugmentation: Annotation(),
  esHits: Annotation(),
  milvusHits: Annotation(),
  merged: Annotation(),
  topDocuments: Annotation(),
  answer: Annotation(),
});

function docFromEsHit(hit) {
  const s = hit._source ?? {};
  const text = [s.note_title ?? s.title, s.note_body ?? s.content]
    .filter(Boolean)
    .join("\n");
  return new Document({
    pageContent: text,
    metadata: { id: hit._id, source: "es", ...s },
  });
}

/** RRF 平滑常数 k：原论文推荐 60（抑制单路 Top1 独大），ES 混合检索 RRF 的默认 rank_constant 也是 60 */
const RRF_K = 60;

/**
 * Reciprocal Rank Fusion：score(d) = Σ_lists 1 / (k + rank_i(d))
 * - 只用名次、不看原始分数，回避 BM25 与向量相似度的量纲不可比问题；
 * - 同一文档被多份列表命中时得分累加，天然给「多路共识」升权；
 * - 单份列表内同 id 只记最靠前的一次；无 id / 空正文的文档丢弃且不占名次（与原 dedupe 策略一致）；
 * - 同分兜底：出现列表数多者 → 最小名次小者 → id 字典序，输出稳定可复现。
 * @param {Array<{name: string, docs: Document[]}>} rankedLists 有序候选列表（每份内部即一份排名）
 * @returns {Document[]} 融合去重后的新 Document；metadata 附 rrf: { score, votes, ranks }，不修改入参
 */
function rrfFuse(rankedLists, { k = RRF_K } = {}) {
  const acc = new Map(); // id -> { doc, score, ranks: { 列表名: 名次 } }
  for (const { name, docs } of rankedLists ?? []) {
    const seenInList = new Set(); // 同一列表内按 id 去重，只记最靠前名次
    let validRank = 0; // 名次只对有效文档计数：脏数据不挤占后续文档的名次
    for (let i = 0; i < (docs ?? []).length; i++) {
      const doc = docs[i];
      if (!doc?.pageContent) continue;
      const id =
        doc.metadata?.id != null ? String(doc.metadata.id).trim() : "";
      if (!id || seenInList.has(id)) continue;
      seenInList.add(id);
      validRank += 1;
      const entry = acc.get(id) ?? { doc, score: 0, ranks: {} };
      entry.score += 1 / (k + validRank);
      entry.ranks[name] = validRank;
      acc.set(id, entry);
    }
  }

  const entries = [...acc.values()];
  entries.sort((a, b) => {
    if (a.score !== b.score) return b.score - a.score;
    const aVotes = Object.keys(a.ranks).length;
    const bVotes = Object.keys(b.ranks).length;
    if (aVotes !== bVotes) return bVotes - aVotes;
    const aMin = Math.min(...Object.values(a.ranks));
    const bMin = Math.min(...Object.values(b.ranks));
    if (aMin !== bMin) return aMin - bMin;
    return String(a.doc.metadata.id).localeCompare(String(b.doc.metadata.id));
  });

  return entries.map((e) =>
    new Document({
      pageContent: e.doc.pageContent,
      metadata: {
        ...e.doc.metadata,
        rrf: {
          score: e.score,
          votes: Object.keys(e.ranks).length,
          ranks: e.ranks,
        },
      },
    }),
  );
}

function printDocs(label, docs) {
  console.log(`\n=== ${label} (${docs?.length ?? 0} 条) ===`);
  for (let i = 0; i < (docs ?? []).length; i++) {
    const d = docs[i];
    const preview = (d.pageContent ?? "").slice(0, 200).replace(/\n/g, " ");
    console.log(`[${i}] ${preview}${d.pageContent?.length > 200 ? "…" : ""}`);
    console.log(`    metadata:`, d.metadata ?? {});
  }
}

/** 打印 RRF 融合结果：融合名次、id、总分、该文档在各列表中的原始名次、双库命中汇总（与基线 printMergedDocs 对齐） */
function printFusedDocs(label, docs, limit = 10) {
  const all = docs ?? [];
  const list = all.slice(0, limit);
  let both = 0;
  let esOnly = 0;
  let milvusOnly = 0;
  for (const d of all) {
    const ranks = d.metadata?.rrf?.ranks ?? {};
    const inEs = "es" in ranks;
    const inMilvus = "milvus" in ranks;
    if (inEs && inMilvus) both++;
    else if (inEs) esOnly++;
    else if (inMilvus) milvusOnly++;
  }
  console.log(`\n=== ${label}（前 ${list.length} / 共 ${all.length} 条）===`);
  for (let i = 0; i < list.length; i++) {
    const d = list[i];
    const rrf = d.metadata?.rrf;
    const id = String(d.metadata?.id ?? "-");
    const score = typeof rrf?.score === "number" ? rrf.score.toFixed(4) : "-";
    const ranks = JSON.stringify(rrf?.ranks ?? {});
    const preview = (d.pageContent ?? "").slice(0, 60).replace(/\n/g, " ");
    console.log(
      `[${i}] id=${id} score=${score} ranks=${ranks} ${preview}${d.pageContent?.length > 60 ? "…" : ""}`,
    );
  }
  console.log(
    `  汇总：双库命中 ${both} / 仅 ES ${esOnly} / 仅 Milvus ${milvusOnly}（RRF 给双库命中文档累加两份 1/(k+rank)）`,
  );
}

/** 打印 LLM 生成的多角度检索问句及逐条检索列表 */
function printQueryRewrite(original, augmentation) {
  const qs = augmentation?.queries ?? [];
  const forRetrieval = retrievalQueryStrings(original, augmentation);

  console.log(`\n--- 查询扩展（LLM 生成 ${qs.length} 条检索问句）---`);
  console.log("原始 query:", original ?? "");
  for (let i = 0; i < qs.length; i++) console.log(`  [${i + 1}] ${qs[i] ?? ""}`);
  console.log(
    `\n逐条 ES + Milvus（共 ${forRetrieval.length} 条检索串，含原始问题）:`,
  );
  for (let i = 0; i < forRetrieval.length; i++) {
    console.log(`  [${i + 1}] ${forRetrieval[i] ?? ""}`);
  }
}

function stringifyMessageContent(content) {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return String(content ?? "");
  return content
    .map((c) =>
      typeof c === "string" ? c : typeof c?.text === "string" ? c.text : "",
    )
    .join("");
}

function formatDocsAsContext(docs) {
  return (docs ?? [])
    .map((d, i) => {
      const meta = d.metadata ?? {};
      const src = meta.source ?? "";
      const id = meta.id != null ? String(meta.id) : "";
      const head = id ? `[${i + 1}] id=${id}${src ? ` source=${src}` : ""}` : `[${i + 1}]`;
      return `${head}\n${d.pageContent ?? ""}`;
    })
    .join("\n\n---\n\n");
}

const ANSWER_PROMPT = ChatPromptTemplate.fromMessages([
  [
    "system",
    `你是阅读用户「生活笔记」知识库并作答的助手。
规则：
- 只根据下方「检索片段」推断答案；片段里没有的信息不要编造。
- 若片段不足以回答，明确说明「笔记里未提到」，并可给出一句保守建议。
- 回答简洁有条理，可使用简短列表；口吻自然中文。`,
  ],
  [
    "human",
    `用户问题：{query}

检索片段：
{context}`,
  ],
]);

const NO_CONTEXT_PROMPT = ChatPromptTemplate.fromMessages([
  [
    "system",
    `你是阅读用户「生活笔记」知识库并作答的助手。当前没有检索到任何片段。
请用一两句话说明无法从笔记中回答，并礼貌询问用户是否换个说法或补充关键词。`,
  ],
  ["human", "用户问题：{query}"],
]);

export function compileHybridRetrievalGraph(esClient, milvus, reranker, chatModel) {
  const ES_K = 15;
  const MILVUS_K = 15;

  return new StateGraph(HybridRetrievalState)
    .addNode("query_augment", async (state) => ({
      queryAugmentation: await augmentQuery(chatModel, state.query ?? ""),
    }))
    .addNode("es_recall", async (state) => {
      const qs = retrievalQueryStrings(state.query, state.queryAugmentation);
      const n = Math.max(1, qs.length);
      const kEach = Math.max(2, Math.ceil(ES_K / n));
      const batches = await Promise.all(
        qs.map((q) =>
          esClient.search({
            index: INDEX,
            size: kEach,
            query: {
              multi_match: {
                query: q,
                fields: ["note_title^2", "note_body", "title", "content"],
                type: "best_fields",
                analyzer: "ik_smart",
              },
            },
          }),
        ),
      );
      // 每条检索串各自是一份 ES 排名列表 → 库内 RRF 得到 es 通道排名
      // （替代原 dedupeDocsById 的「首现顺序」，那会让第 1 条问句的结果垄断前排）
      return {
        esHits: rrfFuse(
          batches.map((res, i) => ({
            name: `q${i + 1}`,
            docs: (res.hits?.hits ?? []).map(docFromEsHit),
          })),
        ),
      };
    })
    .addNode("milvus_recall", async (state) => {
      const qs = retrievalQueryStrings(state.query, state.queryAugmentation);
      const n = Math.max(1, qs.length);
      const kEach = Math.max(2, Math.ceil(MILVUS_K / n));
      const batches = await Promise.all(
        qs.map((q) => milvus.similaritySearch(q, kEach)),
      );
      // 同上：多条问句的 Milvus 排名列表 → 库内 RRF
      return {
        milvusHits: rrfFuse(
          batches.map((docs, i) => ({ name: `q${i + 1}`, docs })),
        ),
      };
    })
    // 跨库融合：es / milvus 两份通道排名再做一次 RRF（两级 RRF）
    .addNode("merge", async (state) => ({
      merged: rrfFuse([
        { name: "es", docs: state.esHits },
        { name: "milvus", docs: state.milvusHits },
      ]),
    }))
    .addNode("rerank", async (state) => {
      const merged = state.merged ?? [];
      if (!merged.length) return { topDocuments: [] };
      const topDocuments = await reranker.compressDocuments(merged, state.query);
      return { topDocuments };
    })
    .addNode("generate_answer", async (state) => {
      const query = state.query ?? "";
      const docs = state.topDocuments ?? [];
      if (!docs.length) {
        const chain = NO_CONTEXT_PROMPT.pipe(chatModel);
        const msg = await chain.invoke({ query });
        return { answer: stringifyMessageContent(msg.content).trim() };
      }
      const chain = ANSWER_PROMPT.pipe(chatModel);
      const msg = await chain.invoke({
        query,
        context: formatDocsAsContext(docs),
      });
      return { answer: stringifyMessageContent(msg.content).trim() };
    })
    .addEdge(START, "query_augment")
    .addEdge("query_augment", "es_recall")
    .addEdge("query_augment", "milvus_recall")
    .addEdge(["es_recall", "milvus_recall"], "merge")
    .addEdge("merge", "rerank")
    .addEdge("rerank", "generate_answer")
    .addEdge("generate_answer", END)
    .compile();
}

const esClient = new Client({ node: "http://localhost:9200" });
const embeddings = new OpenAIEmbeddings({
  model: process.env.EMBEDDINGS_MODEL_NAME,
  apiKey: process.env.EMBEDDINGS_API_KEY,
  configuration: {
    baseURL: process.env.EMBEDDINGS_BASE_URL,
  },
});
const milvus = await Milvus.fromExistingCollection(embeddings, {
  url: "http://localhost:19530",
  collectionName: INDEX,
  textField: "doc_text",
  vectorField: "embedding",
});
const reranker = new DashScopeRerank({
  apiKey: process.env.OPENAI_API_KEY,
  model: process.env.RERANK_MODEL,
  topN: 3,
  baseUrl: process.env.RERANK_URL,
});

const chatModel = new ChatOpenAI({
  model: process.env.OPENAI_MODEL_NAME,
  apiKey: process.env.OPENAI_API_KEY,
  temperature: 0.2,
  configuration: {
    baseURL:
      process.env.OPENAI_BASE_URL
  },
});

/** 示例用户 query（字符串列表） */
const SAMPLE_QUERIES = [
  // "你是谁？",
  // "PO-20250409-K9 滤芯订单",
  // "家里无线老是断断续续的咋整啊",
  // "那个黑凉粉粉怎么冲不结块",
  "明火炖太久汤汁又黏又涩，起锅前要怎么处理才不腻",
];

const graph = compileHybridRetrievalGraph(esClient, milvus, reranker, chatModel);

const drawable = await graph.getGraphAsync();
console.log(drawable.drawMermaid());

for (const query of SAMPLE_QUERIES) {
  console.log(`query: ${query}`);

  const state = await graph.invoke({ query });

  printQueryRewrite(state.query, state.queryAugmentation);
  console.log("\n（原始 JSON）", JSON.stringify(state.queryAugmentation));

  printDocs("Elasticsearch 检索（库内 RRF 后）", state.esHits);
  printDocs("Milvus 检索（库内 RRF 后）", state.milvusHits);
  printFusedDocs("跨库 RRF 融合（merged）", state.merged);
  printDocs("重排后保留", state.topDocuments ?? []);

  console.log("\n=== 大模型生成回答 ===\n");
  console.log(state.answer ?? "");
}
