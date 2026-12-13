<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { message, type FormInstance } from 'ant-design-vue'
import { categoryApi } from '../../api'
import { ApiError } from '../../api/client'
import type { CategoryNode } from '../../types'
import { flattenCategories } from '../../utils'

function stripEmpty(nodes: CategoryNode[]): CategoryNode[] {
  return nodes.map((node) => {
    const children = node.children?.length ? stripEmpty(node.children) : undefined
    return { ...node, children }
  })
}

const tree = ref<CategoryNode[]>([])
const open = ref(false)
const editing = ref<CategoryNode | null>(null)
const formRef = ref<FormInstance>()

const formState = reactive<{
  name: string
  parentId?: string
  sort?: number
  description?: string
}>({
  name: '',
  parentId: undefined,
  sort: undefined,
  description: undefined,
})

const columns = [
  { title: '名称', dataIndex: 'name', key: 'name' },
  { title: '排序', dataIndex: 'sort', key: 'sort', width: 80 },
  { title: '说明', dataIndex: 'description', key: 'description' },
  { title: '操作', key: 'action', width: 180 },
]

const dataSource = computed(() => stripEmpty(tree.value))
const parentOptions = computed(() =>
  flattenCategories(tree.value)
    .filter((item) => item.id !== editing.value?.id)
    .map((item) => ({ value: item.id, label: item.label })),
)

async function load() {
  try {
    tree.value = await categoryApi.tree()
  } catch (error) {
    message.error(error instanceof ApiError ? error.message : '加载失败')
  }
}

onMounted(() => void load())

function openCreate() {
  editing.value = null
  formState.name = ''
  formState.parentId = undefined
  formState.sort = undefined
  formState.description = undefined
  formRef.value?.resetFields()
  open.value = true
}

function openEdit(row: CategoryNode) {
  editing.value = row
  formState.name = row.name
  formState.parentId = row.parentId && row.parentId !== '0' ? row.parentId : undefined
  formState.sort = row.sort
  formState.description = row.description ?? undefined
  open.value = true
}

async function handleDelete(id: string) {
  try {
    await categoryApi.remove(id)
    message.success('已删除')
    void load()
  } catch (error) {
    message.error(error instanceof ApiError ? error.message : '删除失败')
  }
}

async function submitForm() {
  try {
    await formRef.value?.validate()
  } catch {
    return
  }
  try {
    const body = {
      name: formState.name,
      parentId: formState.parentId || '0',
      sort: formState.sort ?? 0,
      description: formState.description,
    }
    if (editing.value) await categoryApi.update(editing.value.id, body)
    else await categoryApi.create(body)
    message.success('已保存')
    open.value = false
    void load()
  } catch (error) {
    message.error(error instanceof ApiError ? error.message : '保存失败')
  }
}
</script>

<template>
  <div class="kh-page">
    <a-button type="primary" style="margin-bottom: 16px" @click="openCreate">
      新建分类
    </a-button>

    <a-table
      row-key="id"
      :data-source="dataSource"
      :columns="columns"
      :pagination="false"
    >
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'description'">
          {{ record.description || '-' }}
        </template>
        <template v-else-if="column.key === 'action'">
          <a @click="openEdit(record)">编辑</a>
          <a-popconfirm title="确认删除该分类？" @confirm="handleDelete(record.id)">
            <a style="margin-left: 12px">删除</a>
          </a-popconfirm>
        </template>
      </template>
    </a-table>

    <a-modal
      v-model:open="open"
      :title="editing ? '编辑分类' : '新建分类'"
      destroy-on-close
      @ok="submitForm"
    >
      <a-form ref="formRef" :model="formState" layout="vertical">
        <a-form-item name="name" label="名称" :rules="[{ required: true }]">
          <a-input v-model:value="formState.name" />
        </a-form-item>
        <a-form-item name="parentId" label="上级分类">
          <a-select
            v-model:value="formState.parentId"
            allow-clear
            placeholder="不选则为一级分类"
            :options="parentOptions"
          />
        </a-form-item>
        <a-form-item name="sort" label="排序">
          <a-input-number v-model:value="formState.sort" :min="0" style="width: 100%" />
        </a-form-item>
        <a-form-item name="description" label="说明">
          <a-textarea v-model:value="formState.description" :rows="2" />
        </a-form-item>
      </a-form>
    </a-modal>
  </div>
</template>
