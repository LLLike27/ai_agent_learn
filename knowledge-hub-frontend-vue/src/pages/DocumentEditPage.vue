<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { message } from 'ant-design-vue'
import { categoryApi, documentApi, teamApi } from '../api'
import { ApiError } from '../api/client'
import { useAuth } from '../auth'
import type { DocumentItem, TeamItem } from '../types'
import { canWriteDocument, flattenCategories, flattenTeams, isAdmin } from '../utils'

const route = useRoute()
const router = useRouter()
const user = useAuth()

const id = computed(() => (route.params.id ? String(route.params.id) : undefined))
const isNew = computed(() => !id.value)
const loading = ref(!isNew.value)
const forbidden = ref(false)
const teams = ref<TeamItem[]>([])
const categories = ref<{ value: string; label: string }[]>([])
const doc = ref<DocumentItem | null>(null)

const formState = reactive<{
  title: string
  summary?: string
  tags?: string
  categoryId?: string
  isPublic: boolean
  teamId?: string
  content: string
}>({
  title: '',
  summary: undefined,
  tags: undefined,
  categoryId: undefined,
  isPublic: false,
  teamId: undefined,
  content: '',
})

watch(
  user,
  (u) => {
    const req = isAdmin(u) ? teamApi.tree().then(flattenTeams) : teamApi.mine()
    req
      .then((res) => {
        teams.value = res
      })
      .catch(() => {
        teams.value = []
      })
    categoryApi
      .tree()
      .then((tree) => {
        categories.value = flattenCategories(tree).map((item) => ({
          value: item.id,
          label: item.label,
        }))
      })
      .catch(() => {
        categories.value = []
      })
  },
  { immediate: true },
)

watch(
  [id, user],
  async ([nextId, u]) => {
    if (!nextId) {
      doc.value = null
      forbidden.value = false
      loading.value = false
      formState.title = ''
      formState.summary = undefined
      formState.tags = undefined
      formState.categoryId = undefined
      formState.isPublic = false
      formState.teamId = undefined
      formState.content = ''
      return
    }
    loading.value = true
    forbidden.value = false
    try {
      const next = await documentApi.get(nextId)
      if (!canWriteDocument(u, next)) {
        forbidden.value = true
        message.error('无权编辑该文档')
        return
      }
      doc.value = next
      formState.title = next.title
      formState.summary = next.summary ?? undefined
      formState.tags = next.tags ?? undefined
      formState.categoryId = next.categoryId || undefined
      formState.isPublic = next.isPublic
      formState.teamId = next.teamId || undefined
      formState.content = next.content || ''
    } catch (error) {
      if (error instanceof ApiError && error.status === 403) {
        forbidden.value = true
        message.error('无权查看该文档')
      } else {
        message.error(error instanceof ApiError ? error.message : '加载失败')
      }
    } finally {
      loading.value = false
    }
  },
  { immediate: true },
)

const teamOptions = computed(() => {
  const options = teams.value.map((team) => ({
    value: team.id,
    label: team.teamName,
  }))
  if (doc.value?.teamId && !options.some((item) => item.value === doc.value?.teamId)) {
    options.push({ value: doc.value.teamId, label: '当前团队' })
  }
  return options
})

async function onFinish() {
  try {
    const payload = {
      title: formState.title,
      content: formState.content,
      summary: formState.summary || undefined,
      tags: formState.tags || undefined,
      categoryId: formState.categoryId || null,
      isPublic: formState.isPublic,
      teamId: formState.teamId || null,
    }
    if (isNew.value) {
      const created = await documentApi.create({
        ...payload,
        status: 0,
      })
      message.success('已保存为草稿')
      void router.push(`/documents/${created.id}`)
    } else if (id.value) {
      await documentApi.update(id.value, payload)
      message.success('已保存')
      void router.push(`/documents/${id.value}`)
    }
  } catch (error) {
    message.error(error instanceof ApiError ? error.message : '保存失败')
  }
}
</script>

<template>
  <div v-if="loading" class="kh-page">
    <a-spin />
  </div>
  <div v-else-if="forbidden" class="kh-page">
    <a-empty description="无权编辑该文档">
      <a-button @click="router.push('/documents')">返回列表</a-button>
    </a-empty>
  </div>
  <div v-else class="kh-page">
    <h2 style="margin-top: 0">{{ isNew ? '新建文档' : '编辑文档' }}</h2>
    <p class="kh-access-hint">
      公开：所有登录用户可见。指定团队：发布后团队成员可见。都不选：仅自己可见。
    </p>
    <a-form :model="formState" layout="vertical" @finish="onFinish">
      <a-form-item name="title" label="标题" :rules="[{ required: true }]">
        <a-input v-model:value="formState.title" />
      </a-form-item>
      <a-form-item name="summary" label="摘要">
        <a-textarea v-model:value="formState.summary" :rows="2" />
      </a-form-item>
      <a-form-item name="tags" label="标签">
        <a-input v-model:value="formState.tags" placeholder="逗号分隔，如 SOP,发布" />
      </a-form-item>
      <a-form-item name="categoryId" label="分类">
        <a-select
          v-model:value="formState.categoryId"
          allow-clear
          placeholder="选择分类"
          :options="categories"
        />
      </a-form-item>
      <a-form-item
        name="isPublic"
        label="公开"
        extra="打开后，已发布文档对所有登录用户可见"
      >
        <a-switch v-model:checked="formState.isPublic" />
      </a-form-item>
      <a-form-item
        name="teamId"
        label="所属团队"
        :extra="
          teamOptions.length
            ? '发布后，该团队成员可见（即使未公开）'
            : '你尚未加入任何团队，只能设为公开或仅自己可见'
        "
      >
        <a-select
          v-model:value="formState.teamId"
          allow-clear
          placeholder="不指定则仅自己可见（未公开时）"
          :options="teamOptions"
          :disabled="!teamOptions.length"
        />
      </a-form-item>
      <a-form-item name="content" label="正文（Markdown）" :rules="[{ required: true }]">
        <a-textarea v-model:value="formState.content" :rows="18" />
      </a-form-item>
      <a-button type="primary" html-type="submit">保存</a-button>
      <a-button style="margin-left: 8px" @click="router.back()">取消</a-button>
    </a-form>
  </div>
</template>
