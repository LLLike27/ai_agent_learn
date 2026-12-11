<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { message, type FormInstance } from 'ant-design-vue'
import { permissionApi, roleApi } from '../../api'
import { ApiError } from '../../api/client'
import type { PermissionNode, RoleItem } from '../../types'

interface PermTreeNode {
  title: string
  key: string
  children?: PermTreeNode[]
}

function toTree(nodes: PermissionNode[]): PermTreeNode[] {
  return nodes.map((n) => ({
    title: `${n.permissionName} (${n.permissionCode})`,
    key: n.id,
    children: n.children?.length ? toTree(n.children) : undefined,
  }))
}

const items = ref<RoleItem[]>([])
const tree = ref<PermissionNode[]>([])
const createOpen = ref(false)
const permRole = ref<RoleItem | null>(null)
const checked = ref<string[]>([])
const formRef = ref<FormInstance>()

const formState = reactive<{
  roleName: string
  roleCode: string
  description?: string
}>({
  roleName: '',
  roleCode: '',
  description: undefined,
})

const columns = [
  { title: '名称', dataIndex: 'roleName', key: 'roleName' },
  { title: '编码', dataIndex: 'roleCode', key: 'roleCode' },
  { title: '说明', dataIndex: 'description', key: 'description' },
  { title: '操作', key: 'action' },
]

const treeData = computed(() => toTree(tree.value))

async function load() {
  try {
    items.value = await roleApi.list()
  } catch (error) {
    message.error(error instanceof ApiError ? error.message : '加载失败')
  }
}

onMounted(() => {
  void load()
  permissionApi
    .tree()
    .then((res) => {
      tree.value = res
    })
    .catch(() => undefined)
})

async function openPerm(row: RoleItem) {
  permRole.value = row
  try {
    const res = await roleApi.permissions(row.id)
    checked.value = res.permissionIds
  } catch (error) {
    message.error(error instanceof ApiError ? error.message : '读取权限失败')
  }
}

async function submitCreate() {
  try {
    await formRef.value?.validate()
  } catch {
    return
  }
  try {
    await roleApi.create({ ...formState })
    message.success('已创建')
    createOpen.value = false
    formState.roleName = ''
    formState.roleCode = ''
    formState.description = undefined
    formRef.value?.resetFields()
    void load()
  } catch (error) {
    message.error(error instanceof ApiError ? error.message : '创建失败')
  }
}

async function submitPerms() {
  if (!permRole.value) return
  try {
    await roleApi.assignPermissions(permRole.value.id, checked.value)
    message.success('已保存')
    permRole.value = null
  } catch (error) {
    message.error(error instanceof ApiError ? error.message : '保存失败')
  }
}

function onTreeCheck(keys: unknown) {
  if (Array.isArray(keys)) {
    checked.value = keys.map(String)
  } else if (keys && typeof keys === 'object' && 'checked' in keys) {
    const list = (keys as { checked: unknown[] }).checked
    checked.value = list.map(String)
  }
}
</script>

<template>
  <div class="kh-page">
    <a-button type="primary" style="margin-bottom: 16px" @click="createOpen = true">
      新建角色
    </a-button>

    <a-table row-key="id" :data-source="items" :columns="columns">
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'action'">
          <a @click="openPerm(record)">权限</a>
        </template>
      </template>
    </a-table>

    <a-modal v-model:open="createOpen" title="新建角色" @ok="submitCreate">
      <a-form ref="formRef" :model="formState" layout="vertical">
        <a-form-item name="roleName" label="名称" :rules="[{ required: true }]">
          <a-input v-model:value="formState.roleName" />
        </a-form-item>
        <a-form-item name="roleCode" label="编码" :rules="[{ required: true }]">
          <a-input v-model:value="formState.roleCode" placeholder="如 ROLE_EDITOR" />
        </a-form-item>
        <a-form-item name="description" label="说明">
          <a-input v-model:value="formState.description" />
        </a-form-item>
      </a-form>
    </a-modal>

    <a-modal
      :open="Boolean(permRole)"
      :title="permRole ? `权限：${permRole.roleName}` : '权限'"
      :width="560"
      @cancel="permRole = null"
      @ok="submitPerms"
    >
      <a-tree
        checkable
        :checked-keys="checked"
        :tree-data="treeData"
        @check="onTreeCheck"
      />
    </a-modal>
  </div>
</template>
