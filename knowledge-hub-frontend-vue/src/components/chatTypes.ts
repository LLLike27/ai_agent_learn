import type { UIMessage } from 'ai'
import type { ChatSource, GraphViewEdge, GraphViewNode } from '../types'

export type RetrieveHit = {
  index: number
  documentId: string
  documentTitle: string
  heading: string | null
}

/** 与后端 ChatIntent 一致；kb = 知识库 */
export type ChatIntent =
  | 'chitchat'
  | 'profile'
  | 'kb'
  | 'web'
  | 'kb_then_web'

/** data-intent：本轮路由，决定是否展示知识库/图谱/联网范围 */
export type IntentPart = {
  intent: ChatIntent
  label: string
  query: string
  graphQueries?: string[]
  allowRetrieve: boolean
  allowGraph: boolean
  allowWeb: boolean
}

/** data-graph：对话过程卡里用与图谱页相同的力导向图 */
export type GraphHit = {
  query?: string
  entities?: Array<{ name: string; type?: string | null; description?: string | null }>
  relations?: Array<{ source: string; relation: string; target: string }>
  documents?: Array<{ documentId: string; title: string }>
  error?: string
}

/** data-eval：ok 表示资料切题，不是「有召回条数」 */
export type EvalPart = {
  ok: boolean
  reason:
    | 'ok'
    | 'retried_ok'
    | 'empty'
    | 'retried_empty'
    | 'irrelevant'
    | 'retried_irrelevant'
    | 'error'
  text: string
  retried: boolean
  query: string
  retryQuery?: string
}

export type KhUIMessage = UIMessage<
  unknown,
  {
    status: { stage: string; text: string }
    think: { text: string }
    sources: ChatSource[]
    retrieve: { query: string; items: RetrieveHit[] }
    intent: IntentPart
    eval: EvalPart
    graph: GraphHit
    session: { sessionId: string }
  }
>

export type WebSearchHit = {
  title: string
  url: string
  snippet: string
  siteName?: string
}

export type WebSearchResult = {
  query: string
  items: WebSearchHit[]
  error?: string
}

export function sourcesFromParts(parts: KhUIMessage['parts']): ChatSource[] {
  for (const part of parts) {
    if (part.type === 'data-sources' && Array.isArray(part.data)) {
      return part.data
    }
  }
  return []
}

/** 只保留回答里实际标了 [n] 的资料，避免无关召回也占引用区 */
export function citedSources(sources: ChatSource[], answer: string): ChatSource[] {
  const used = new Set(
    [...answer.matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1])),
  )
  if (!used.size) return []
  return sources.filter((s) => used.has(s.index))
}

export function textFromParts(parts: KhUIMessage['parts']): string {
  return parts
    .filter((part): part is { type: 'text'; text: string } => part.type === 'text')
    .map((part) => stripInternalToolJson(part.text))
    .filter(Boolean)
    .join('')
}

/** 评估/改写模型的 JSON 不应出现在回答里 */
export function stripInternalToolJson(text: string): string {
  return text
    .split('\n')
    .filter((line) => !isInternalToolJson(line.trim()))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function isInternalToolJson(text: string): boolean {
  if (!text.startsWith('{')) return false
  try {
    const obj = JSON.parse(text) as Record<string, unknown>
    if (obj == null || typeof obj !== 'object' || Array.isArray(obj)) return false
    const keys = Object.keys(obj)
    if (keys.includes('relevant') && keys.includes('reason')) return true
    if (keys.length === 1 && keys[0] === 'query') return true
    if (keys.includes('intent') && keys.includes('standalone_query')) return true
    return false
  } catch {
    return false
  }
}

export function historyToUIMessages(
  rows: Array<{
    id: string
    role: 'user' | 'assistant'
    content: string
    sources?: ChatSource[] | null
  }>,
): KhUIMessage[] {
  return rows.map((row) => {
    if (row.role === 'user') {
      return {
        id: row.id,
        role: 'user',
        parts: [{ type: 'text', text: row.content }],
      }
    }
    const parts: KhUIMessage['parts'] = []
    if (row.sources?.length) {
      parts.push({ type: 'data-sources', data: row.sources })
    }
    parts.push({ type: 'text', text: row.content })
    return { id: row.id, role: 'assistant', parts }
  })
}

export function graphHitToView(data: GraphHit): {
  nodes: GraphViewNode[]
  edges: GraphViewEdge[]
} {
  const nodes: GraphViewNode[] = []
  const seen = new Set<string>()
  for (const entity of data.entities ?? []) {
    const id = `entity:${entity.name}`
    if (seen.has(id)) continue
    seen.add(id)
    nodes.push({
      id,
      name: entity.name,
      kind: 'entity',
      type: entity.type,
      description: entity.description,
    })
  }
  for (const doc of data.documents ?? []) {
    const id = `doc:${doc.documentId}`
    if (seen.has(id)) continue
    seen.add(id)
    nodes.push({
      id,
      name: doc.title || doc.documentId,
      kind: 'document',
      documentId: doc.documentId,
    })
  }
  const edges: GraphViewEdge[] = []
  const edgeKeys = new Set<string>()
  const pushEdge = (edge: GraphViewEdge) => {
    const key = `${edge.source}\t${edge.relation}\t${edge.target}`
    if (edgeKeys.has(key)) return
    if (!seen.has(edge.source) || !seen.has(edge.target)) return
    edgeKeys.add(key)
    edges.push(edge)
  }
  for (const rel of data.relations ?? []) {
    pushEdge({
      source: `entity:${rel.source}`,
      target: `entity:${rel.target}`,
      relation: rel.relation,
      kind: 'related',
    })
  }
  const entityIds = nodes.filter((n) => n.kind === 'entity').map((n) => n.id)
  const docIds = nodes.filter((n) => n.kind === 'document').map((n) => n.id)
  const mentionAll = docIds.length * entityIds.length <= 16
  for (const docId of docIds) {
    const targets = mentionAll ? entityIds : entityIds.slice(0, 1)
    for (const entityId of targets) {
      pushEdge({
        source: docId,
        target: entityId,
        relation: '提及',
        kind: 'mentions',
      })
    }
  }
  return { nodes, edges }
}

export function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

export function asRecord(value: unknown): Record<string, unknown> {
  if (value && typeof value === 'object') return value as Record<string, unknown>
  return {}
}

/** LangChain tool 结果经常是 JSON 字符串或带 content 的消息对象 */
export function parseToolPayload(value: unknown): Record<string, unknown> | null {
  if (typeof value === 'string') {
    try {
      return parseToolPayload(JSON.parse(value))
    } catch {
      return null
    }
  }
  if (!value || typeof value !== 'object') return null
  const rec = value as Record<string, unknown>
  if (typeof rec.content === 'string') {
    const nested = parseToolPayload(rec.content)
    if (nested) return nested
  }
  return rec
}

export function asWebSearchResult(value: unknown): WebSearchResult | null {
  const rec = parseToolPayload(value)
  if (!rec) return null
  return {
    query: typeof rec.query === 'string' ? rec.query : '',
    items: Array.isArray(rec.items) ? (rec.items as WebSearchHit[]) : [],
    error: typeof rec.error === 'string' ? rec.error : undefined,
  }
}
