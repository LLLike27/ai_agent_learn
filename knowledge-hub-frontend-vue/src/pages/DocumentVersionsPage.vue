<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { message } from 'ant-design-vue'
import { documentApi } from '../api'
import { ApiError } from '../api/client'
import DocumentMarkdown from '../components/DocumentMarkdown.vue'
import type { DocumentVersion } from '../types'
import { formatTime } from '../utils'

const route = useRoute()
const router = useRouter()
const id = computed(() => String(route.params.id || ''))
const items = ref<DocumentVersion[]>([])
const current = ref<DocumentVersion | null>(null)
const loading = ref(true)

async function load() {
  loading.value = true
  try {
    const rows = await documentApi.versions(id.value)
    items.value = rows
    current.value = rows[0] ?? null
  } catch (error) {
    message.error(error instanceof ApiError ? error.message : '加载失败')
  } finally {
    loading.value = false
  }
}

watch(id, () => void load(), { immediate: true })

async function handleRestore() {
  if (!current.value) return
  try {
    await documentApi.restoreVersion(id.value, current.value.id)
    message.success('已回滚为新版本')
    void load()
  } catch (error) {
    message.error(error instanceof ApiError ? error.message : '回滚失败')
  }
}
</script>

<template>
  <div v-if="loading" class="kh-page">
    <a-spin />
  </div>
  <div v-else class="kh-page">
    <a-space style="margin-bottom: 16px">
      <a-button @click="router.push(`/documents/${id}`)">返回文档</a-button>
    </a-space>
    <h2 style="margin-top: 0">历史版本</h2>
    <p class="kh-access-hint">回滚会把选中版本的正文写成一条新版本，原来的记录仍保留。</p>
    <a-empty v-if="!items.length" description="还没有版本记录。编辑并保存正文后会出现在这里。" />
    <div style="display: flex; gap: 24px; align-items: flex-start">
      <a-list style="width: 280px; flex: none" :data-source="items">
        <template #renderItem="{ item }">
          <a-list-item
            :style="{
              cursor: 'pointer',
              background: current?.id === item.id ? '#f5f5f5' : undefined,
            }"
            @click="current = item"
          >
            <div>
              <div>v{{ item.version }} {{ item.title }}</div>
              <a-typography-text type="secondary">
                {{ formatTime(item.createdAt) }}
              </a-typography-text>
            </div>
          </a-list-item>
        </template>
      </a-list>
      <div v-if="current" style="flex: 1; min-width: 0">
        <a-space style="margin-bottom: 12px">
          <a-typography-text strong>{{ current.title }}</a-typography-text>
          <a-button type="primary" @click="handleRestore">回滚到此版本</a-button>
        </a-space>
        <DocumentMarkdown :content="current.content || ''" />
      </div>
    </div>
  </div>
</template>
