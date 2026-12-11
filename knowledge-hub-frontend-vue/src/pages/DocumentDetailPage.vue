<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { message } from 'ant-design-vue'
import { documentApi } from '../api'
import { ApiError } from '../api/client'
import { useAuth } from '../auth'
import DocumentEngagement from '../components/DocumentEngagement.vue'
import DocumentMarkdown from '../components/DocumentMarkdown.vue'
import FileTypeIcon from '../components/FileTypeIcon.vue'
import type { DocumentItem } from '../types'
import { DOC_STATUS, can, canWriteDocument, formatTime, visibilityMeta } from '../utils'

const route = useRoute()
const router = useRouter()
const user = useAuth()
const doc = ref<DocumentItem | null>(null)
const loading = ref(true)
const forbidden = ref(false)

const id = computed(() => String(route.params.id || ''))
const statusMeta = computed(() => (doc.value ? DOC_STATUS[doc.value.status] : undefined))
const vis = computed(() => (doc.value ? visibilityMeta(doc.value) : null))
const writable = computed(() => (doc.value ? canWriteDocument(user.value, doc.value) : false))

async function load() {
  loading.value = true
  forbidden.value = false
  try {
    doc.value = await documentApi.get(id.value)
  } catch (error) {
    doc.value = null
    if (error instanceof ApiError && error.status === 403) {
      forbidden.value = true
      message.error('无权查看该文档')
    } else {
      message.error(error instanceof ApiError ? error.message : '加载失败')
    }
  } finally {
    loading.value = false
  }
}

watch(id, () => void load(), { immediate: true })

async function handlePublish() {
  try {
    doc.value = await documentApi.publish(id.value)
    message.success('已发布（若开启审核则进入待审）')
  } catch (error) {
    message.error(error instanceof ApiError ? error.message : '发布失败')
  }
}

async function handleSaveDraft() {
  try {
    doc.value = await documentApi.saveDraft(id.value)
    message.success('已下架为草稿')
  } catch (error) {
    message.error(error instanceof ApiError ? error.message : '操作失败')
  }
}

async function handleArchive() {
  try {
    doc.value = await documentApi.archive(id.value)
    message.success('已归档')
  } catch (error) {
    message.error(error instanceof ApiError ? error.message : '归档失败')
  }
}

async function handleDelete() {
  try {
    await documentApi.remove(id.value)
    message.success('已删除')
    void router.push('/documents')
  } catch (error) {
    message.error(error instanceof ApiError ? error.message : '删除失败')
  }
}
</script>

<template>
  <div v-if="loading" class="kh-page">
    <a-spin />
  </div>
  <div v-else-if="!doc" class="kh-page">
    <a-empty :description="forbidden ? '无权查看该文档' : '文档不存在或已删除'">
      <a-button @click="router.push('/documents')">返回列表</a-button>
    </a-empty>
  </div>
  <div v-else class="kh-page">
    <a-space style="margin-bottom: 12px" wrap>
      <a-button @click="router.push('/documents')">返回列表</a-button>
      <a-button
        v-if="can(user, 'document:edit') && writable"
        @click="router.push(`/documents/${id}/edit`)"
      >
        编辑
      </a-button>
      <a-button v-if="writable" @click="router.push(`/documents/${id}/versions`)">版本</a-button>
      <a-button
        v-if="can(user, 'document:edit') && writable && (doc.status === 0 || doc.status === 2)"
        type="primary"
        @click="handlePublish"
      >
        发布
      </a-button>
      <template v-if="can(user, 'document:edit') && writable && doc.status === 1">
        <a-button @click="handleSaveDraft">下架编辑</a-button>
        <a-button @click="handleArchive">归档</a-button>
      </template>
      <a-popconfirm
        v-if="can(user, 'document:delete') && writable"
        title="确认删除该文档？"
        @confirm="handleDelete"
      >
        <a-button danger>删除</a-button>
      </a-popconfirm>
    </a-space>

    <a-typography-title
      :level="3"
      style="margin-bottom: 8px; display: flex; align-items: center; gap: 10px"
    >
      <FileTypeIcon :name="doc.title" :size="28" />
      {{ doc.title }}
    </a-typography-title>

    <a-space wrap>
      <a-tag :color="statusMeta?.color">{{ statusMeta?.label }}</a-tag>
      <a-tag v-if="vis" :color="vis.color">{{ vis.label }}</a-tag>
      <a-tag v-if="doc.categoryName">{{ doc.categoryName }}</a-tag>
      <span style="color: #8c8c8c">更新于 {{ formatTime(doc.updatedAt) }}</span>
    </a-space>

    <a-typography-paragraph v-if="doc.summary" type="secondary" style="margin-top: 12px">
      {{ doc.summary }}
    </a-typography-paragraph>

    <DocumentMarkdown :content="doc.content || ''" />
    <DocumentEngagement :doc="doc" @change="doc = $event" />
  </div>
</template>
