<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { message } from 'ant-design-vue'
import { notificationApi } from '../api'
import { ApiError } from '../api/client'
import type { NotificationItem } from '../types'
import { formatTime } from '../utils'

const TYPE_LABEL: Record<string, string> = {
  like: '点赞',
  comment: '评论',
  system: '站内',
}

const router = useRouter()
const items = ref<NotificationItem[]>([])
const total = ref(0)
const page = ref(1)
const pageSize = 20

const pagination = computed(() => ({
  current: page.value,
  pageSize,
  total: total.value,
  onChange: (p: number) => void load(p),
}))

async function load(nextPage = page.value) {
  try {
    const res = await notificationApi.list(nextPage, pageSize)
    items.value = res.items
    total.value = res.total
    page.value = nextPage
  } catch (error) {
    message.error(error instanceof ApiError ? error.message : '加载失败')
  }
}

onMounted(() => void load(1))

async function open(item: NotificationItem) {
  try {
    if (!item.isRead) {
      await notificationApi.markRead(item.id)
      items.value = items.value.map((row) =>
        row.id === item.id ? { ...row, isRead: true } : row,
      )
    }
  } catch {
    // 已读失败仍允许跳转
  }
  if (item.documentId) void router.push(`/documents/${item.documentId}`)
}

async function markAllRead() {
  try {
    await notificationApi.markAllRead()
    items.value = items.value.map((row) => ({ ...row, isRead: true }))
  } catch (error) {
    message.error(error instanceof ApiError ? error.message : '操作失败')
  }
}
</script>

<template>
  <div class="kh-page">
    <a-space style="margin-bottom: 16px">
      <h2 style="margin: 0">通知</h2>
      <a-button @click="markAllRead">全部已读</a-button>
    </a-space>
    <a-list
      :data-source="items"
      :pagination="pagination"
      :locale="{ emptyText: '暂无通知' }"
    >
      <template #renderItem="{ item }">
        <a-list-item
          :style="{
            cursor: item.documentId ? 'pointer' : 'default',
            background: item.isRead ? undefined : '#f6ffed',
          }"
          @click="open(item)"
        >
          <a-list-item-meta>
            <template #title>
              <a-space>
                <a-tag v-if="!item.isRead" color="green">未读</a-tag>
                <a-tag>{{ TYPE_LABEL[item.type] || item.type }}</a-tag>
                <span>{{ item.title }}</span>
              </a-space>
            </template>
            <template #description>
              <div>
                <div v-if="item.content">{{ item.content }}</div>
                <a-typography-text type="secondary">
                  {{ item.senderName ? `${item.senderName} · ` : '' }}
                  {{ formatTime(item.createdAt) }}
                </a-typography-text>
              </div>
            </template>
          </a-list-item-meta>
        </a-list-item>
      </template>
    </a-list>
  </div>
</template>
