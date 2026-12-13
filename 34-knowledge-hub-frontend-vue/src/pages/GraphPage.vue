<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { Empty, message } from 'ant-design-vue'
import {
  CompressOutlined,
  DownloadOutlined,
  MinusOutlined,
  PlusOutlined,
  ReloadOutlined,
  SearchOutlined,
} from '@ant-design/icons-vue'
import { graphApi } from '../api'
import { ApiError } from '../api/client'
import EntityTypePie from '../components/EntityTypePie.vue'
import ForceGraph from '../components/ForceGraph.vue'
import type { GraphOverview, GraphViewNode } from '../types'
import { formatTime } from '../utils'

type DateLike = { toISOString?: () => string }

const emptyOverview: GraphOverview = {
  nodes: [],
  edges: [],
  stats: {
    nodeCount: 0,
    edgeCount: 0,
    documentCount: 0,
    entityCount: 0,
    tagCount: 0,
    mentionCount: 0,
    relatedCount: 0,
    entityTypes: [],
  },
  topEntities: [],
  recentNodes: [],
  entityTypes: [],
}

const router = useRouter()
const keyword = ref('')
const entityType = ref<string | undefined>(undefined)
const dateRange = ref<[DateLike, DateLike] | undefined>(undefined)
const from = ref<string | undefined>(undefined)
const to = ref<string | undefined>(undefined)
const data = ref<GraphOverview>(emptyOverview)
const loading = ref(false)
const selected = ref<GraphViewNode | null>(null)
const forceGraphRef = ref<InstanceType<typeof ForceGraph> | null>(null)

const typeOptions = computed(() => data.value.entityTypes.map((t) => ({ value: t, label: t })))

async function load(next?: {
  keyword?: string
  entityType?: string | null
  from?: string | null
  to?: string | null
}) {
  loading.value = true
  try {
    const res = await graphApi.overview({
      keyword: (next?.keyword ?? keyword.value).trim() || undefined,
      entityType:
        (next && 'entityType' in next ? next.entityType : entityType.value) || undefined,
      from: (next && 'from' in next ? next.from : from.value) || undefined,
      to: (next && 'to' in next ? next.to : to.value) || undefined,
      docLimit: 24,
    })
    data.value = res
    selected.value = null
  } catch (error) {
    message.error(error instanceof ApiError ? error.message : '图谱加载失败')
  } finally {
    loading.value = false
  }
}

onMounted(() => void load())

function onTypeChange(v: unknown) {
  const val = typeof v === 'string' ? v : undefined
  entityType.value = val
  void load({ entityType: val ?? null })
}

function onRangeChange(dates: unknown) {
  const pair = Array.isArray(dates) ? (dates as [DateLike?, DateLike?]) : null
  from.value = pair?.[0]?.toISOString?.()
  to.value = pair?.[1]?.toISOString?.()
}

function handleReset() {
  keyword.value = ''
  entityType.value = undefined
  dateRange.value = undefined
  from.value = undefined
  to.value = undefined
  void load({
    keyword: '',
    entityType: null,
    from: null,
    to: null,
  })
}
</script>

<template>
  <div class="kh-graph-layout">
    <div class="kh-graph-main">
      <div class="kh-graph-toolbar">
        <a-input
          v-model:value="keyword"
          allow-clear
          placeholder="输入关键词检索你有权限的图谱…"
          style="width: 240px"
          @press-enter="load()"
        >
          <template #prefix>
            <SearchOutlined style="color: #bfbfbf" />
          </template>
        </a-input>
        <a-select
          :value="entityType"
          allow-clear
          placeholder="节点类型"
          style="width: 150px"
          :options="typeOptions"
          @change="onTypeChange"
        />
        <a-range-picker v-model:value="dateRange" @change="onRangeChange" />
        <a-button @click="handleReset">重置</a-button>
        <a-button type="primary" :loading="loading" @click="load()">检索</a-button>
        <div style="flex: 1; color: #8c8c8c; font-size: 12px">
          仅展示你有权限的文档及其实体
        </div>
        <a-button @click="forceGraphRef?.exportPng()">
          <template #icon>
            <DownloadOutlined />
          </template>
          导出图谱
        </a-button>
      </div>

      <div class="kh-graph-canvas">
        <ForceGraph
          v-if="data.nodes.length"
          ref="forceGraphRef"
          :nodes="data.nodes"
          :edges="data.edges"
          @node-click="selected = $event"
        />
        <div v-else class="kh-graph-empty">
          <a-spin v-if="loading" />
          <a-empty v-else description="暂无你有权限的图谱数据。发布文档后会写入 Neo4j。" />
        </div>
        <div v-if="loading && data.nodes.length" class="kh-graph-loading">
          <a-spin />
        </div>

        <div class="kh-graph-legend">
          <span><i style="background: #1677ff" /> 文档</span>
          <span><i style="background: #52c41a" /> 知识点</span>
          <span><i style="background: #fa8c16" /> 人物</span>
          <span><i style="background: #13c2c2" /> 组织</span>
          <span><i style="background: #722ed1" /> 标签</span>
          <span><span class="kh-legend-line kh-legend-blue" /> 提及</span>
          <span><span class="kh-legend-dash kh-legend-grey" /> 关联</span>
          <span><span class="kh-legend-dash kh-legend-purple" /> 标注</span>
        </div>

        <div class="kh-graph-zoom">
          <a-button size="small" @click="forceGraphRef?.zoomIn()">
            <template #icon><PlusOutlined /></template>
          </a-button>
          <a-button size="small" @click="forceGraphRef?.zoomOut()">
            <template #icon><MinusOutlined /></template>
          </a-button>
          <a-button size="small" @click="forceGraphRef?.reset()">
            <template #icon><CompressOutlined /></template>
          </a-button>
          <a-button size="small" @click="load()">
            <template #icon><ReloadOutlined /></template>
          </a-button>
        </div>

        <div class="kh-graph-hint">可拖拽节点，滚轮缩放；点击文档节点打开正文</div>
      </div>
    </div>

    <aside class="kh-graph-side">
      <div class="kh-graph-card">
        <h4>图谱数据统计</h4>
        <div class="kh-graph-stats">
          <div>
            <b>{{ data.stats.documentCount }}</b>
            <span>文档节点</span>
          </div>
          <div>
            <b>{{ data.stats.entityCount }}</b>
            <span>知识点</span>
          </div>
          <div>
            <b>{{ data.stats.relatedCount }}</b>
            <span>实体关系</span>
          </div>
          <div>
            <b>{{ data.stats.mentionCount }}</b>
            <span>文档提及</span>
          </div>
          <div>
            <b>{{ data.stats.tagCount }}</b>
            <span>当前标签</span>
          </div>
          <div>
            <b>{{ data.stats.edgeCount }}</b>
            <span>画布边数</span>
          </div>
        </div>
      </div>

      <div class="kh-graph-card">
        <h4>知识点类型分布</h4>
        <EntityTypePie v-if="data.stats.entityTypes.length" :items="data.stats.entityTypes" />
        <a-empty v-else :image="Empty.PRESENTED_IMAGE_SIMPLE" description="暂无" />
      </div>

      <div class="kh-graph-card">
        <h4>热门知识点 TOP5</h4>
        <ol v-if="data.topEntities.length" class="kh-graph-rank">
          <li v-for="(e, i) in data.topEntities" :key="e.name">
            <span class="kh-rank">{{ i + 1 }}</span>
            <span class="kh-rank-name">{{ e.name }}</span>
            <span class="kh-rank-n">{{ e.degree }}</span>
          </li>
        </ol>
        <a-empty v-else :image="Empty.PRESENTED_IMAGE_SIMPLE" description="暂无" />
      </div>

      <div class="kh-graph-card">
        <h4>最近更新节点</h4>
        <div v-for="n in data.recentNodes" :key="n.id" class="kh-graph-recent">
          <div>{{ n.name }}</div>
          <small>{{ formatTime(n.updatedAt) }}</small>
        </div>
      </div>

      <div v-if="selected" class="kh-graph-card">
        <h4>当前节点</h4>
        <a-space direction="vertical" :size="4">
          <div>{{ selected.name }}</div>
          <div style="color: #8c8c8c; font-size: 12px">
            {{
              selected.kind === 'document'
                ? '文档'
                : selected.kind === 'tag'
                  ? '标签'
                  : selected.type || '知识点'
            }}
          </div>
          <div v-if="selected.description">{{ selected.description }}</div>
          <a-button
            v-if="selected.documentId"
            type="link"
            style="padding: 0"
            @click="router.push(`/documents/${selected.documentId}`)"
          >
            打开文档
          </a-button>
        </a-space>
      </div>
    </aside>
  </div>
</template>
