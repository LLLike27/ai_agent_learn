<script setup lang="ts">
import { computed, ref } from 'vue'
import { getToolName, isToolUIPart } from 'ai'
import AnswerMarkdown from './AnswerMarkdown.vue'
import SourceCiteList from './SourceCiteList.vue'
import ForceGraph from './ForceGraph.vue'
import {
  asRecord,
  asWebSearchResult,
  citedSources,
  graphHitToView,
  hostOf,
  parseToolPayload,
  sourcesFromParts,
  stripInternalToolJson,
  textFromParts,
  type EvalPart,
  type GraphHit,
  type IntentPart,
  type KhUIMessage,
  type RetrieveHit,
  type WebSearchResult,
} from './chatTypes'

const props = withDefaults(
  defineProps<{
    messageId: string
    parts: KhUIMessage['parts']
    role: KhUIMessage['role']
    showSources?: boolean
  }>(),
  { showSources: true },
)

const activeCite = ref<number | null>(null)

const sources = computed(() =>
  citedSources(sourcesFromParts(props.parts), textFromParts(props.parts)),
)

const texts = computed(() =>
  props.parts
    .filter(
      (part): part is { type: 'text'; text: string } =>
        part.type === 'text' && Boolean(part.text) && Boolean(stripInternalToolJson(part.text)),
    )
    .map((part) => stripInternalToolJson(part.text)),
)

type ProcessNode =
  | { key: string; kind: 'think'; text: string; streaming: boolean }
  | { key: string; kind: 'status'; text: string }
  | { key: string; kind: 'intent'; data: IntentPart }
  | { key: string; kind: 'eval'; data: EvalPart }
  | {
      key: string
      kind: 'graph'
      data: GraphHit
      pending: boolean
      empty: boolean
      tone: string
      label: string
      view: ReturnType<typeof graphHitToView>
    }
  | {
      key: string
      kind: 'kb'
      pending: boolean
      failed: boolean
      tone: string
      label: string
      query: string
      count?: number
      error?: string
      items: RetrieveHit[]
    }
  | {
      key: string
      kind: 'rewrite'
      tone: string
      title: string
      failed: boolean
      error?: string
      previous: string
      query: string
    }
  | { key: string; kind: 'source-url'; url: string; title: string }
  | {
      key: string
      kind: 'web'
      query: string
      pending: boolean
      failed: boolean
      count: number
      label: string
      tone?: string
      error?: string
      output: WebSearchResult | null
    }

function makeGraphNode(key: string, data: GraphHit, pending = false): ProcessNode {
  const entities = data.entities ?? []
  const relations = data.relations ?? []
  const empty = !entities.length && !relations.length
  const failed = Boolean(data.error) || (!pending && empty)
  const tone = pending ? 'pending' : failed ? 'failed' : 'ok'
  const label = pending
    ? '正在检索知识图谱'
    : data.error
      ? '图谱检索失败'
      : empty
        ? '图谱中没有匹配实体'
        : '已检索实体关系'
  return {
    key,
    kind: 'graph',
    data,
    pending,
    empty,
    tone,
    label,
    view: graphHitToView(data),
  }
}

const processNodes = computed<ProcessNode[]>(() => {
  if (props.role === 'user') return []
  const parts = props.parts
  const hasRetrieve = parts.some(
    (part) =>
      part.type === 'data-retrieve' ||
      (isToolUIPart(part) && getToolName(part) === 'retrieve_knowledge'),
  )
  const hasIntent = parts.some((part) => part.type === 'data-intent')
  const hasRewrite = parts.some(
    (part) => isToolUIPart(part) && getToolName(part) === 'rewrite_query',
  )
  const hasGraph = parts.some(
    (part) =>
      part.type === 'data-graph' ||
      (isToolUIPart(part) && getToolName(part) === 'retrieve_graph'),
  )
  const hasGraphTool = parts.some(
    (part) => isToolUIPart(part) && getToolName(part) === 'retrieve_graph',
  )

  const nodes: ProcessNode[] = []
  let reasoningBuf: string[] = []
  let reasoningStreaming = false
  let thinkKey = 0

  const flushReasoning = () => {
    if (!reasoningBuf.length) return
    nodes.push({
      key: `think-${thinkKey}`,
      kind: 'think',
      text: reasoningBuf.join('\n\n'),
      streaming: reasoningStreaming,
    })
    thinkKey += 1
    reasoningBuf = []
    reasoningStreaming = false
  }

  parts.forEach((part, i) => {
    if (part.type === 'reasoning' || part.type === 'data-think') {
      const text = 'text' in part && typeof part.text === 'string' ? part.text : ''
      if (text) reasoningBuf.push(text)
      if ('state' in part && part.state === 'streaming') reasoningStreaming = true
      return
    }

    flushReasoning()

    if (
      part.type === 'step-start' ||
      part.type === 'data-session' ||
      part.type === 'data-sources' ||
      part.type === 'source-document' ||
      part.type === 'text'
    ) {
      return
    }

    if (part.type === 'data-status') {
      if (part.data.stage === 'generate') return
      if (part.data.stage === 'retrieve' && hasRetrieve) return
      if (part.data.stage === 'intent' && hasIntent) return
      if (part.data.stage === 'rewrite' && hasRewrite) return
      if (part.data.stage === 'graph' && hasGraph) return
      nodes.push({ key: `status-${i}`, kind: 'status', text: part.data.text })
      return
    }

    if (part.type === 'data-intent') {
      nodes.push({ key: `intent-${i}`, kind: 'intent', data: part.data })
      return
    }

    if (part.type === 'data-eval') {
      nodes.push({ key: `eval-${i}`, kind: 'eval', data: part.data })
      return
    }

    if (part.type === 'data-graph') {
      if (hasGraphTool) return
      nodes.push(makeGraphNode(`graph-${i}`, part.data, false))
      return
    }

    if (part.type === 'data-retrieve') {
      const items = part.data.items
      const count = items.length
      nodes.push({
        key: `retrieve-${i}`,
        kind: 'kb',
        pending: false,
        failed: !count,
        tone: !count ? 'failed' : 'ok',
        label: count ? '已检索可见文档' : '未检索到相关资料',
        query: part.data.query,
        count,
        items,
      })
      return
    }

    if (isToolUIPart(part) && getToolName(part) === 'retrieve_knowledge') {
      const input = asRecord(part.input)
      const pending = part.state === 'input-streaming' || part.state === 'input-available'
      const rec = parseToolPayload(part.output)
      const query =
        (typeof rec?.query === 'string' && rec.query) ||
        (typeof input.query === 'string' ? input.query : '')
      const items = Array.isArray(rec?.items) ? (rec.items as RetrieveHit[]) : []
      const failed = part.state === 'output-error' || typeof rec?.error === 'string'
      const label = pending
        ? '正在检索知识库'
        : failed
          ? '检索失败'
          : items.length
            ? '已检索可见文档'
            : '未检索到相关资料'
      const totalFailed = failed || !items.length
      nodes.push({
        key: `kb-tool-${i}`,
        kind: 'kb',
        pending,
        failed: totalFailed,
        tone: pending ? 'pending' : totalFailed ? 'failed' : 'ok',
        label,
        query,
        count: !pending && items.length ? items.length : undefined,
        error: failed ? String(rec?.error || part.errorText || '检索失败') : undefined,
        items: !failed ? items : [],
      })
      return
    }

    if (isToolUIPart(part) && getToolName(part) === 'retrieve_graph') {
      const input = asRecord(part.input)
      const pending = part.state === 'input-streaming' || part.state === 'input-available'
      const rec = parseToolPayload(part.output)
      const hit: GraphHit = {
        query:
          (typeof rec?.query === 'string' && rec.query) ||
          (typeof input.query === 'string' ? input.query : ''),
        entities: Array.isArray(rec?.entities)
          ? (rec.entities as GraphHit['entities'])
          : [],
        relations: Array.isArray(rec?.relations)
          ? (rec.relations as GraphHit['relations'])
          : [],
        documents: Array.isArray(rec?.documents)
          ? (rec.documents as GraphHit['documents'])
          : [],
        error:
          typeof rec?.error === 'string'
            ? rec.error
            : part.state === 'output-error'
              ? part.errorText || '图谱检索失败'
              : undefined,
      }
      nodes.push(makeGraphNode(`graph-tool-${i}`, hit, pending))
      return
    }

    if (isToolUIPart(part) && getToolName(part) === 'rewrite_query') {
      const rec = parseToolPayload(part.output)
      const pending = part.state === 'input-streaming' || part.state === 'input-available'
      const failed = part.state === 'output-error' || typeof rec?.error === 'string'
      const query = typeof rec?.query === 'string' ? rec.query : ''
      const previous = typeof rec?.previousQuery === 'string' ? rec.previousQuery : ''
      const tone = pending ? 'pending' : failed ? 'failed' : 'ok'
      const title = pending ? '正在改写检索词' : failed ? '改写失败' : '已改写检索词'
      nodes.push({
        key: `rewrite-${i}`,
        kind: 'rewrite',
        tone,
        title,
        failed,
        error: failed ? String(rec?.error || part.errorText || '改写失败') : undefined,
        previous,
        query,
      })
      return
    }

    if (part.type === 'source-url') {
      nodes.push({
        key: `source-url-${i}`,
        kind: 'source-url',
        url: part.url,
        title: part.title || part.url,
      })
      return
    }

    if (isToolUIPart(part) && getToolName(part) === 'web_search') {
      const input = asRecord(part.input)
      const query = typeof input.query === 'string' ? input.query : ''
      const pending = part.state === 'input-streaming' || part.state === 'input-available'
      const output = asWebSearchResult(part.output)
      const failed = part.state === 'output-error' || Boolean(output?.error)
      const count = output?.items?.length ?? 0
      const label = pending ? '正在搜索公开信息' : failed ? '搜索失败' : '已搜索公开信息'
      const tone = pending ? 'pending' : failed ? 'failed' : count ? 'ok' : undefined
      nodes.push({
        key: `web-${i}`,
        kind: 'web',
        query,
        pending,
        failed,
        count,
        label,
        tone,
        error: output?.error || part.errorText,
        output,
      })
    }
  })

  flushReasoning()
  return nodes
})
</script>

<template>
  <template v-if="role === 'user'">
    <div v-for="(text, i) in texts" :key="i" class="kh-bubble-text">
      {{ text }}
    </div>
  </template>
  <template v-else>
    <div v-if="processNodes.length" class="kh-trace">
      <template v-for="node in processNodes" :key="node.key">
        <div v-if="node.kind === 'status'" class="kh-trace-item kh-trace-status pending">
          <span class="kh-trace-node" aria-hidden="true" />
          <div class="kh-trace-card">
            <div class="kh-trace-status">{{ node.text }}</div>
          </div>
        </div>

        <div
          v-else-if="node.kind === 'think'"
          :class="['kh-trace-item kh-trace-think', { pending: node.streaming }]"
        >
          <span class="kh-trace-node" aria-hidden="true" />
          <div class="kh-trace-card">
            <details class="kh-note" open>
              <summary class="kh-panel-head">
                <span class="kh-panel-type">思考过程</span>
                <span class="kh-panel-title">{{ node.streaming ? '思考中…' : '已完成' }}</span>
              </summary>
              <p class="kh-note-body">{{ node.text }}</p>
            </details>
          </div>
        </div>

        <div v-else-if="node.kind === 'intent'" class="kh-trace-item kh-trace-intent">
          <span class="kh-trace-node" aria-hidden="true" />
          <div class="kh-trace-card">
            <div class="kh-panel">
              <div class="kh-panel-head">
                <span class="kh-panel-type">意图识别</span>
                <span class="kh-panel-title">{{ node.data.label }}</span>
              </div>
              <dl class="kh-meta">
                <div v-if="node.data.query">
                  <dt>建议检索词</dt>
                  <dd>{{ node.data.query }}</dd>
                </div>
                <div v-if="node.data.graphQueries?.length">
                  <dt>图谱词</dt>
                  <dd>{{ node.data.graphQueries.join(' / ') }}</dd>
                </div>
                <div>
                  <dt>范围</dt>
                  <dd>
                    <span :class="node.data.allowRetrieve ? 'on' : 'off'">知识库</span>
                    <span :class="node.data.allowGraph ? 'on' : 'off'">图谱</span>
                    <span :class="node.data.allowWeb ? 'on' : 'off'">联网</span>
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        </div>

        <div
          v-else-if="node.kind === 'eval'"
          :class="[
            'kh-trace-item kh-trace-eval',
            !node.data.ok ? 'failed' : node.data.retried ? 'warn' : 'ok',
          ]"
        >
          <span class="kh-trace-node" aria-hidden="true" />
          <div class="kh-trace-card">
            <div class="kh-panel">
              <div class="kh-panel-head">
                <span class="kh-panel-type">检索评估</span>
                <span
                  :class="[
                    'kh-badge',
                    !node.data.ok ? 'failed' : node.data.retried ? 'warn' : 'ok',
                  ]"
                >
                  {{ !node.data.ok ? '不足' : node.data.retried ? '已改写' : '切题' }}
                </span>
                <span class="kh-panel-title">{{ node.data.text }}</span>
              </div>
              <dl v-if="node.data.query || node.data.retryQuery" class="kh-meta">
                <div v-if="node.data.query">
                  <dt>检索词</dt>
                  <dd>{{ node.data.query }}</dd>
                </div>
                <div v-if="node.data.retryQuery">
                  <dt>改写词</dt>
                  <dd>{{ node.data.retryQuery }}</dd>
                </div>
              </dl>
            </div>
          </div>
        </div>

        <div
          v-else-if="node.kind === 'graph'"
          :class="['kh-trace-item kh-trace-graph', node.tone]"
        >
          <span class="kh-trace-node" aria-hidden="true" />
          <div class="kh-trace-card">
            <details class="kh-sheet" open>
              <summary class="kh-panel-head">
                <span class="kh-panel-type">图谱</span>
                <span class="kh-panel-title">{{ node.label }}</span>
                <span v-if="node.data.query" class="kh-panel-sub">{{ node.data.query }}</span>
                <b
                  v-if="!node.pending && (node.data.entities?.length ?? 0) > 0"
                  class="kh-panel-n"
                >
                  {{ node.data.entities?.length }}
                </b>
              </summary>
              <div v-if="node.data.error" class="kh-step-err">{{ node.data.error }}</div>
              <div v-else-if="!node.pending && !node.empty" class="kh-trace-graph-canvas">
                <ForceGraph :nodes="node.view.nodes" :edges="node.view.edges" />
              </div>
            </details>
          </div>
        </div>

        <div v-else-if="node.kind === 'kb'" :class="['kh-trace-item kh-trace-kb', node.tone]">
          <span class="kh-trace-node" aria-hidden="true" />
          <div class="kh-trace-card">
            <details class="kh-sheet" open>
              <summary class="kh-panel-head">
                <span class="kh-panel-type">知识库</span>
                <span class="kh-panel-title">{{ node.label }}</span>
                <span v-if="node.query" class="kh-panel-sub">{{ node.query }}</span>
                <b v-if="node.count" class="kh-panel-n">{{ node.count }}</b>
              </summary>
              <div v-if="node.error" class="kh-step-err">{{ node.error }}</div>
              <ol v-else-if="node.items.length" class="kh-sheet-docs">
                <li v-for="hit in node.items" :key="`${hit.documentId}-${hit.index}`">
                  <em>{{ String(hit.index).padStart(2, '0') }}</em>
                  <span>
                    {{ hit.documentTitle }}
                    <small v-if="hit.heading">{{ hit.heading }}</small>
                  </span>
                </li>
              </ol>
            </details>
          </div>
        </div>

        <div
          v-else-if="node.kind === 'rewrite'"
          :class="['kh-trace-item kh-trace-rewrite', node.tone]"
        >
          <span class="kh-trace-node" aria-hidden="true" />
          <div class="kh-trace-card">
            <div class="kh-panel">
              <div class="kh-panel-head">
                <span class="kh-panel-type">改写</span>
                <span class="kh-panel-title">{{ node.title }}</span>
              </div>
              <div v-if="node.failed" class="kh-step-err">{{ node.error }}</div>
              <dl v-else-if="node.previous || node.query" class="kh-meta">
                <div v-if="node.previous">
                  <dt>上次</dt>
                  <dd>{{ node.previous }}</dd>
                </div>
                <div v-if="node.query">
                  <dt>新检索词</dt>
                  <dd>{{ node.query }}</dd>
                </div>
              </dl>
            </div>
          </div>
        </div>

        <a
          v-else-if="node.kind === 'source-url'"
          class="kh-web-link"
          :href="node.url"
          target="_blank"
          rel="noreferrer"
        >
          {{ node.title }}
        </a>

        <div
          v-else-if="node.kind === 'web'"
          :class="['kh-trace-item kh-trace-web', node.tone]"
        >
          <span class="kh-trace-node" aria-hidden="true" />
          <div class="kh-trace-card">
            <details class="kh-links" :open="node.pending || node.failed || !node.count">
              <summary class="kh-panel-head">
                <span class="kh-panel-type">联网</span>
                <span class="kh-panel-title">{{ node.label }}</span>
                <span v-if="node.query" class="kh-panel-sub">{{ node.query }}</span>
                <b v-if="!node.pending && node.count" class="kh-panel-n">{{ node.count }}</b>
              </summary>
              <div v-if="node.failed" class="kh-step-err">{{ node.error }}</div>
              <div v-else-if="node.count && node.output" class="kh-link-grid">
                <a
                  v-for="hit in node.output.items"
                  :key="hit.url"
                  class="kh-link-tile"
                  :href="hit.url"
                  target="_blank"
                  rel="noreferrer"
                >
                  <span class="kh-link-fav">
                    {{ hostOf(hit.url).slice(0, 1).toUpperCase() }}
                  </span>
                  <span class="kh-link-title">{{ hit.title }}</span>
                  <span class="kh-link-host">{{ hostOf(hit.url) }}</span>
                </a>
              </div>
            </details>
          </div>
        </div>
      </template>
    </div>

    <div v-for="(text, i) in texts" :key="`text-${i}`" class="kh-bubble-md">
      <AnswerMarkdown
        :text="text"
        :sources="sources"
        :scope="messageId"
        @cite="activeCite = $event"
      />
    </div>

    <SourceCiteList
      v-if="showSources && sources.length"
      :items="sources"
      :scope="messageId"
      :active-index="activeCite"
      @select="activeCite = $event"
    />
  </template>
</template>
