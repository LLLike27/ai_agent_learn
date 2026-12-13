<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { message, type TablePaginationConfig } from 'ant-design-vue'
import { documentApi, favoriteApi } from '../api'
import { ApiError } from '../api/client'
import type { DocumentItem } from '../types'
import { DOC_STATUS, formatTime, visibilityMeta } from '../utils'

const router = useRouter()
const items = ref<DocumentItem[]>([])
const total = ref(0)
const page = ref(1)
const pageSize = 10

const columns = [
  { title: '标题', dataIndex: 'title', key: 'title' },
  { title: '状态', dataIndex: 'status', key: 'status', width: 100 },
  { title: '可见性', key: 'visibility', width: 110 },
  { title: '更新时间', dataIndex: 'updatedAt', key: 'updatedAt', width: 180 },
  { title: '操作', key: 'action', width: 100 },
]

const pagination = computed<TablePaginationConfig>(() => ({
  current: page.value,
  pageSize,
  total: total.value,
}))

async function load(nextPage = page.value) {
  try {
    const res = await favoriteApi.list(nextPage, pageSize)
    items.value = res.items
    total.value = res.total
    page.value = nextPage
  } catch (error) {
    message.error(error instanceof ApiError ? error.message : '加载失败')
  }
}

onMounted(() => void load(1))

async function removeFavorite(docId: string) {
  try {
    await documentApi.toggleFavorite(docId)
    message.success('已取消收藏')
    void load()
  } catch (error) {
    message.error(error instanceof ApiError ? error.message : '操作失败')
  }
}

function onTableChange(pag: TablePaginationConfig) {
  void load(pag.current ?? 1)
}
</script>

<template>
  <div class="kh-page">
    <h2 style="margin-top: 0">我的收藏</h2>
    <a-table
      row-key="id"
      :data-source="items"
      :columns="columns"
      :pagination="pagination"
      @change="onTableChange"
    >
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'title'">
          <a @click="router.push(`/documents/${record.id}`)">{{ record.title }}</a>
        </template>
        <template v-else-if="column.key === 'status'">
          <a-tag :color="DOC_STATUS[record.status]?.color">
            {{ DOC_STATUS[record.status]?.label }}
          </a-tag>
        </template>
        <template v-else-if="column.key === 'visibility'">
          <a-tag :color="visibilityMeta(record).color">
            {{ visibilityMeta(record).label }}
          </a-tag>
        </template>
        <template v-else-if="column.key === 'updatedAt'">
          {{ formatTime(record.updatedAt) }}
        </template>
        <template v-else-if="column.key === 'action'">
          <a-button type="link" @click="removeFavorite(record.id)">取消收藏</a-button>
        </template>
      </template>
    </a-table>
  </div>
</template>
