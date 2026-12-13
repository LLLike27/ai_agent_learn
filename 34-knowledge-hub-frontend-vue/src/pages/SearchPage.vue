<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { message } from 'ant-design-vue'
import {
  ClockCircleOutlined,
  FolderOutlined,
  SearchOutlined,
} from '@ant-design/icons-vue'
import { categoryApi, searchApi } from '../api'
import { ApiError } from '../api/client'
import FileTypeIcon from '../components/FileTypeIcon.vue'
import type { SearchHit } from '../types'
import {
  DOC_STATUS,
  flattenCategories,
  formatTime,
  safeHighlight,
  visibilityMeta,
} from '../utils'

const router = useRouter()
const keyword = ref('')
const categoryId = ref<string | undefined>(undefined)
const categories = ref<{ value: string; label: string }[]>([])
const status = ref<number | undefined>(undefined)
const page = ref(1)
const pageSize = 10
const total = ref(0)
const items = ref<SearchHit[]>([])
const loading = ref(false)
const elapsed = ref<number | null>(null)

const statusOptions = [
  { value: 1, label: '已发布' },
  { value: 0, label: '草稿' },
  { value: 3, label: '待审核' },
  { value: 2, label: '已归档' },
]

onMounted(() => {
  categoryApi
    .tree()
    .then((tree) => {
      categories.value = flattenCategories(tree).map((item) => ({
        value: item.id,
        label: item.label,
      }))
    })
    .catch(() => undefined)
})

async function runSearch(nextPage = 1) {
  const q = keyword.value.trim()
  if (!q) {
    message.warning('请输入关键词')
    return
  }
  loading.value = true
  const started = performance.now()
  try {
    const res = await searchApi.search({
      keyword: q,
      page: nextPage,
      pageSize,
      categoryId: categoryId.value || undefined,
    })
    const filtered =
      status.value === undefined
        ? res.items
        : res.items.filter((x) => x.status === status.value)
    items.value = filtered
    total.value = status.value === undefined ? res.total : filtered.length
    page.value = nextPage
    elapsed.value = (performance.now() - started) / 1000
  } catch (error) {
    message.error(error instanceof ApiError ? error.message : '搜索失败')
  } finally {
    loading.value = false
  }
}

function clearFilters() {
  categoryId.value = undefined
  status.value = undefined
}

function hitTags(tags?: string | null) {
  return (tags || '')
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean)
}
</script>

<template>
  <div class="kh-page">
    <p class="kh-access-hint">
      只会检索你有权限的已发布文档：公开、所在团队，以及自己写的。
    </p>
    <div class="kh-search-bar">
      <a-input
        v-model:value="keyword"
        size="large"
        allow-clear
        placeholder="输入关键词，检索你有权限的文档"
        @press-enter="runSearch(1)"
      >
        <template #prefix>
          <SearchOutlined style="color: #bfbfbf" />
        </template>
      </a-input>
      <a-button type="primary" size="large" :loading="loading" @click="runSearch(1)">
        搜索
      </a-button>
    </div>

    <div class="kh-filters">
      <a-select
        v-model:value="categoryId"
        allow-clear
        style="width: 180px"
        placeholder="分类"
        :options="categories"
      />
      <a-select
        v-model:value="status"
        allow-clear
        style="width: 160px"
        placeholder="文档状态"
        :options="statusOptions"
      />
      <a-button @click="clearFilters">清空</a-button>
    </div>

    <div v-if="elapsed !== null" class="kh-result-meta">
      <span>找到约 {{ total }} 条可见结果（用时 {{ elapsed.toFixed(2) }} 秒）</span>
      <span>相关度排序</span>
    </div>

    <a-empty v-if="!items.length && elapsed !== null" description="没有匹配的可见文档" />

    <div v-for="hit in items" :key="hit.id" class="kh-hit">
      <div class="kh-hit-icon">
        <FileTypeIcon :name="hit.title" :size="28" />
      </div>
      <div style="flex: 1">
        <div
          class="kh-hit-title"
          @click="router.push(`/documents/${hit.id}`)"
          v-html="safeHighlight(hit.highlight.title[0] || hit.title)"
        />
        <div
          v-if="hit.highlight.content[0] || hit.highlight.summary[0] || hit.summary"
          class="kh-hit-snippet"
          v-html="
            safeHighlight(
              hit.highlight.content[0] || hit.highlight.summary[0] || hit.summary || '',
            )
          "
        />
        <div class="kh-hit-meta">
          <span><FolderOutlined /> 来自文档库</span>
          <span><ClockCircleOutlined /> 更新时间: {{ formatTime(hit.publishTime) }}</span>
          <a-tag v-if="hit.status != null && DOC_STATUS[hit.status]" :color="DOC_STATUS[hit.status].color">
            {{ DOC_STATUS[hit.status].label }}
          </a-tag>
          <a-tag :color="visibilityMeta(hit).color">{{ visibilityMeta(hit).label }}</a-tag>
          <a-space :size="4">
            <a-tag v-for="t in hitTags(hit.tags)" :key="t">{{ t }}</a-tag>
          </a-space>
        </div>
      </div>
    </div>

    <div v-if="total > pageSize" style="margin-top: 16px; text-align: right">
      <a-pagination
        :current="page"
        :page-size="pageSize"
        :total="total"
        @change="(p: number) => runSearch(p)"
      />
    </div>
  </div>
</template>
