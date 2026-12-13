<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { message, type TablePaginationConfig } from 'ant-design-vue'
import { documentApi } from '../../api'
import { ApiError } from '../../api/client'
import type { ReviewTask } from '../../types'
import { formatTime } from '../../utils'

const status = ref<'pending' | 'approved' | 'rejected'>('pending')
const items = ref<ReviewTask[]>([])
const total = ref(0)
const page = ref(1)
const loading = ref(false)
const task = ref<ReviewTask | null>(null)
const action = ref<'approve' | 'reject'>('approve')
const comment = ref('')

const statusOptions = [
  { value: 'pending', label: '待审' },
  { value: 'approved', label: '已通过' },
  { value: 'rejected', label: '已驳回' },
]

const columns = [
  { title: '文档', dataIndex: 'documentId', key: 'documentId' },
  { title: '结果', dataIndex: 'reviewResult', key: 'reviewResult' },
  { title: '意见', dataIndex: 'reviewComment', key: 'reviewComment' },
  { title: '提交时间', dataIndex: 'createdAt', key: 'createdAt' },
  { title: '操作', key: 'action' },
]

const pagination = computed<TablePaginationConfig>(() => ({
  current: page.value,
  pageSize: 10,
  total: total.value,
}))

async function load(nextPage = page.value) {
  loading.value = true
  try {
    const res = await documentApi.reviewTasks({
      status: status.value,
      page: nextPage,
      pageSize: 10,
    })
    items.value = res.items
    total.value = res.total
    page.value = nextPage
  } catch (error) {
    message.error(error instanceof ApiError ? error.message : '加载失败')
  } finally {
    loading.value = false
  }
}

watch(status, () => void load(1), { immediate: true })

function openReview(row: ReviewTask, nextAction: 'approve' | 'reject') {
  task.value = row
  action.value = nextAction
  comment.value = nextAction === 'approve' ? '内容符合规范，准予发布' : ''
}

async function submitReview() {
  if (!task.value) return
  try {
    if (action.value === 'approve') {
      await documentApi.approve(task.value.id, comment.value || undefined)
    } else {
      if (!comment.value.trim()) {
        message.error('驳回必须填写意见')
        return
      }
      await documentApi.reject(task.value.id, comment.value.trim())
    }
    message.success('已提交')
    task.value = null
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
    <a-space style="margin-bottom: 16px">
      <a-select v-model:value="status" style="width: 160px" :options="statusOptions" />
      <a-button @click="load(1)">刷新</a-button>
    </a-space>

    <a-table
      row-key="id"
      :loading="loading"
      :data-source="items"
      :columns="columns"
      :pagination="pagination"
      @change="onTableChange"
    >
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'documentId'">
          <router-link :to="`/documents/${record.documentId}`">
            {{ record.documentId }}
          </router-link>
        </template>
        <template v-else-if="column.key === 'reviewResult'">
          <a-tag v-if="record.reviewResult == null">待审</a-tag>
          <a-tag v-else-if="record.reviewResult === 1" color="success">通过</a-tag>
          <a-tag v-else color="error">驳回</a-tag>
        </template>
        <template v-else-if="column.key === 'createdAt'">
          {{ formatTime(record.createdAt) }}
        </template>
        <template v-else-if="column.key === 'action'">
          <a-space v-if="record.reviewResult == null">
            <a @click="openReview(record, 'approve')">通过</a>
            <a @click="openReview(record, 'reject')">驳回</a>
          </a-space>
          <span v-else>-</span>
        </template>
      </template>
    </a-table>

    <a-modal
      :open="Boolean(task)"
      :title="action === 'approve' ? '审核通过' : '审核驳回'"
      @cancel="task = null"
      @ok="submitReview"
    >
      <a-textarea v-model:value="comment" :rows="3" />
    </a-modal>
  </div>
</template>
