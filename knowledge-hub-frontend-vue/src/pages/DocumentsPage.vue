<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { message, type TablePaginationConfig } from 'ant-design-vue'
import { categoryApi, documentApi } from '../api'
import { ApiError } from '../api/client'
import { useAuth } from '../auth'
import FileTypeIcon from '../components/FileTypeIcon.vue'
import { fileTypeLabel } from '../components/fileType'
import type { DocumentItem } from '../types'
import {
  DOC_STATUS,
  can,
  canWriteDocument,
  flattenCategories,
  formatTime,
  visibilityMeta,
} from '../utils'

const props = withDefaults(
  defineProps<{
    mine?: boolean
  }>(),
  { mine: false },
)

const user = useAuth()
const router = useRouter()
const title = ref('')
const status = ref<number | undefined>(undefined)
const categoryId = ref<string | undefined>(undefined)
const categories = ref<{ value: string; label: string }[]>([])
const mineOnly = ref(false)
const page = ref(1)
const total = ref(0)
const items = ref<DocumentItem[]>([])
const loading = ref(false)
const uploading = ref(false)
const pageSize = 10

const statusOptions = Object.entries(DOC_STATUS).map(([k, v]) => ({
  value: Number(k),
  label: v.label,
}))

const columns = [
  { title: '标题', dataIndex: 'title', key: 'title' },
  { title: '文件类型', dataIndex: 'title', key: 'fileType', width: 100 },
  { title: '分类', dataIndex: 'categoryName', key: 'categoryName', width: 140 },
  { title: '状态', dataIndex: 'status', key: 'status', width: 100 },
  { title: '可见性', key: 'visibility', width: 110 },
  { title: '更新时间', dataIndex: 'updatedAt', key: 'updatedAt', width: 180 },
  { title: '操作', key: 'action', width: 160 },
]

const pagination = computed<TablePaginationConfig>(() => ({
  current: page.value,
  pageSize,
  total: total.value,
}))

async function load(nextPage = page.value) {
  loading.value = true
  try {
    const res = await documentApi.list({
      page: nextPage,
      pageSize,
      title: title.value.trim() || undefined,
      status: status.value,
      categoryId: categoryId.value,
      mine: props.mine ? 1 : undefined,
      authorId: !props.mine && mineOnly.value ? user.value?.userId : undefined,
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

watch(
  () => props.mine,
  () => {
    title.value = ''
    status.value = undefined
    categoryId.value = undefined
    mineOnly.value = false
    page.value = 1
    categoryApi
      .tree()
      .then((tree) => {
        categories.value = flattenCategories(tree).map((item) => ({
          value: item.id,
          label: item.label,
        }))
      })
      .catch(() => undefined)
    void load(1)
  },
  { immediate: true },
)

async function handleBeforeUpload(file: File) {
  if (uploading.value) return false
  const form = new FormData()
  form.append('file', file)
  uploading.value = true
  const pending = message.loading('正在解析，请留在此页', 0)
  try {
    const res = await documentApi.uploadParse(form)
    pending()
    message.success('已解析为草稿')
    void router.push(`/documents/${res.documentId}`)
  } catch (error) {
    pending()
    message.error(error instanceof ApiError ? error.message : '上传失败')
  } finally {
    uploading.value = false
  }
  return false
}

async function handlePublish(docId: string) {
  try {
    await documentApi.publish(docId)
    message.success('已提交发布')
    void load()
  } catch (error) {
    message.error(error instanceof ApiError ? error.message : '发布失败')
  }
}

function onTableChange(pag: TablePaginationConfig) {
  void load(pag.current ?? 1)
}
</script>

<template>
  <div class="kh-page">
    <h2 style="margin-top: 0">{{ mine ? '我的文档' : '可见文档' }}</h2>
    <p class="kh-access-hint">
      {{
        mine
          ? '这里是你创建的文档，包括草稿、待审核和已发布。'
          : '列表只展示你能看的文档：公开、所在团队，以及自己写的。编辑 / 发布仅作者或管理员可用。'
      }}
    </p>
    <a-space style="margin-bottom: 16px" wrap>
      <a-input
        v-model:value="title"
        allow-clear
        placeholder="标题搜索"
        style="width: 240px"
        @press-enter="load(1)"
      />
      <a-select
        v-model:value="categoryId"
        allow-clear
        placeholder="分类"
        style="width: 180px"
        :options="categories"
      />
      <a-select
        v-model:value="status"
        allow-clear
        placeholder="状态"
        style="width: 140px"
        :options="statusOptions"
      />
      <a-checkbox v-if="!mine" v-model:checked="mineOnly">仅我的</a-checkbox>
      <a-button @click="load(1)">查询</a-button>
      <template v-if="can(user, 'document:create')">
        <a-button type="primary" @click="router.push('/documents/new')">新建文档</a-button>
        <a-upload
          :show-upload-list="false"
          :disabled="uploading"
          :before-upload="handleBeforeUpload"
        >
          <a-button :loading="uploading">{{ uploading ? '解析中' : '上传解析' }}</a-button>
        </a-upload>
      </template>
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
        <template v-if="column.key === 'title'">
          <a
            style="display: inline-flex; align-items: center; gap: 8px"
            @click="router.push(`/documents/${record.id}`)"
          >
            <FileTypeIcon :name="record.title" />
            {{ record.title }}
          </a>
        </template>
        <template v-else-if="column.key === 'fileType'">
          {{ fileTypeLabel(record.title) }}
        </template>
        <template v-else-if="column.key === 'categoryName'">
          {{ record.categoryName || '-' }}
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
          <a-space v-if="can(user, 'document:edit') && canWriteDocument(user, record)">
            <a @click="router.push(`/documents/${record.id}/edit`)">编辑</a>
            <a v-if="record.status === 0" @click="handlePublish(record.id)">发布</a>
          </a-space>
        </template>
      </template>
    </a-table>
  </div>
</template>
