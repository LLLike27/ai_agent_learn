<script setup lang="ts">
import { ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import {
  ClusterOutlined,
  FileTextOutlined,
  MessageOutlined,
  SearchOutlined,
} from '@ant-design/icons-vue'
import { documentApi, userApi } from '../api'
import { useAuth } from '../auth'
import FileTypeIcon from '../components/FileTypeIcon.vue'
import type { DocumentItem, UserStats } from '../types'
import { DOC_STATUS, can, formatTime, visibilityMeta } from '../utils'

const user = useAuth()
const router = useRouter()
const stats = ref<UserStats | null>(null)
const docs = ref<DocumentItem[]>([])

const columns = [
  { title: '标题', dataIndex: 'title', key: 'title' },
  { title: '状态', dataIndex: 'status', key: 'status', width: 100 },
  { title: '可见性', key: 'visibility', width: 110 },
  { title: '更新时间', dataIndex: 'updatedAt', key: 'updatedAt' },
]

watch(
  user,
  (u) => {
    userApi
      .stats()
      .then((res) => {
        stats.value = res
      })
      .catch(() => undefined)
    if (can(u, 'document:list')) {
      documentApi
        .list({ page: 1, pageSize: 8 })
        .then((res) => {
          docs.value = res.items
        })
        .catch(() => undefined)
    } else {
      docs.value = []
    }
  },
  { immediate: true },
)
</script>

<template>
  <div>
    <a-row :gutter="16">
      <a-col :span="6">
        <a-card>
          <a-statistic title="我的文档" :value="stats?.documentCount ?? 0" />
        </a-card>
      </a-col>
      <a-col :span="6">
        <a-card>
          <a-statistic title="浏览合计" :value="stats?.viewCount ?? 0" />
        </a-card>
      </a-col>
      <a-col :span="6">
        <a-card>
          <a-statistic title="点赞合计" :value="stats?.likeCount ?? 0" />
        </a-card>
      </a-col>
      <a-col :span="6">
        <a-card>
          <a-statistic title="评论合计" :value="stats?.commentCount ?? 0" />
        </a-card>
      </a-col>
    </a-row>

    <a-row :gutter="16" style="margin-top: 16px">
      <a-col v-if="can(user, 'document:list')" :span="6">
        <a-card hoverable @click="router.push('/documents')">
          <FileTextOutlined style="color: #1677ff; font-size: 20px" /> 文档管理
        </a-card>
      </a-col>
      <template v-if="can(user, 'search')">
        <a-col :span="6">
          <a-card hoverable @click="router.push('/search')">
            <SearchOutlined style="color: #1677ff; font-size: 20px" /> 文档搜索
          </a-card>
        </a-col>
        <a-col :span="6">
          <a-card hoverable @click="router.push('/chat')">
            <MessageOutlined style="color: #1677ff; font-size: 20px" /> AI 问答
          </a-card>
        </a-col>
        <a-col :span="6">
          <a-card hoverable @click="router.push('/graph')">
            <ClusterOutlined style="color: #1677ff; font-size: 20px" /> 知识图谱
          </a-card>
        </a-col>
      </template>
    </a-row>

    <div class="kh-page" style="margin-top: 16px; min-height: 0">
      <h3 style="margin-top: 0">最近可见文档</h3>
      <a-table
        row-key="id"
        size="middle"
        :pagination="false"
        :data-source="docs"
        :columns="columns"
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
          <template v-else-if="column.key === 'status'">
            <a-tag :color="DOC_STATUS[record.status]?.color">
              {{ DOC_STATUS[record.status]?.label ?? record.status }}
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
        </template>
      </a-table>
    </div>
  </div>
</template>
