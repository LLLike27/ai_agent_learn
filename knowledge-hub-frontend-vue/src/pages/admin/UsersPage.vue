<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { message, type FormInstance, type TablePaginationConfig } from 'ant-design-vue'
import { roleApi, userApi } from '../../api'
import { ApiError } from '../../api/client'
import type { RoleItem, UserVO } from '../../types'
import { formatTime } from '../../utils'

const keyword = ref('')
const page = ref(1)
const total = ref(0)
const items = ref<UserVO[]>([])
const roles = ref<RoleItem[]>([])
const loading = ref(false)
const createOpen = ref(false)
const roleUser = ref<UserVO | null>(null)
const roleCodes = ref<string[]>([])
const pwdUser = ref<UserVO | null>(null)
const newPassword = ref('')
const formRef = ref<FormInstance>()

const createForm = reactive<{
  username: string
  password: string
  realName?: string
  email?: string
  roleCodes?: string[]
}>({
  username: '',
  password: '',
  realName: undefined,
  email: undefined,
  roleCodes: undefined,
})

const columns = [
  { title: '用户名', dataIndex: 'username', key: 'username' },
  { title: '姓名', dataIndex: 'realName', key: 'realName' },
  { title: '邮箱', dataIndex: 'email', key: 'email' },
  { title: '角色', dataIndex: 'roleCodes', key: 'roleCodes' },
  { title: '状态', dataIndex: 'status', key: 'status' },
  { title: '最近登录', dataIndex: 'lastLoginAt', key: 'lastLoginAt' },
  { title: '操作', key: 'action' },
]

const pagination = computed<TablePaginationConfig>(() => ({
  current: page.value,
  pageSize: 10,
  total: total.value,
}))

const roleOptions = computed(() =>
  roles.value.map((r) => ({ value: r.roleCode, label: r.roleName })),
)

async function load(nextPage = page.value) {
  loading.value = true
  try {
    const res = await userApi.page({
      page: nextPage,
      pageSize: 10,
      keyword: keyword.value.trim() || undefined,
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

onMounted(() => {
  void load(1)
  roleApi
    .list()
    .then((res) => {
      roles.value = res
    })
    .catch(() => undefined)
})

function openCreate() {
  createForm.username = ''
  createForm.password = ''
  createForm.realName = undefined
  createForm.email = undefined
  createForm.roleCodes = undefined
  formRef.value?.resetFields()
  createOpen.value = true
}

async function submitCreate() {
  try {
    await formRef.value?.validate()
  } catch {
    return
  }
  try {
    await userApi.create({ ...createForm })
    message.success('已创建')
    createOpen.value = false
    void load(1)
  } catch (error) {
    message.error(error instanceof ApiError ? error.message : '创建失败')
  }
}

async function submitResetPwd() {
  if (!pwdUser.value) return
  if (newPassword.value.length < 6) {
    message.error('密码至少 6 位')
    return
  }
  try {
    await userApi.resetPassword(pwdUser.value.id, newPassword.value)
    message.success('已重置')
    pwdUser.value = null
  } catch (error) {
    message.error(error instanceof ApiError ? error.message : '重置失败')
  }
}

async function submitAssignRoles() {
  if (!roleUser.value || !roleCodes.value.length) {
    message.error('至少选择一个角色')
    return
  }
  try {
    await userApi.assignRoles(roleUser.value.id, roleCodes.value)
    message.success('已更新角色')
    roleUser.value = null
    void load()
  } catch (error) {
    message.error(error instanceof ApiError ? error.message : '更新失败')
  }
}

function onTableChange(pag: TablePaginationConfig) {
  void load(pag.current ?? 1)
}
</script>

<template>
  <div class="kh-page">
    <a-space style="margin-bottom: 16px">
      <a-input
        v-model:value="keyword"
        placeholder="用户名 / 姓名 / 邮箱"
        @press-enter="load(1)"
      />
      <a-button @click="load(1)">查询</a-button>
      <a-button type="primary" @click="openCreate">新建用户</a-button>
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
        <template v-if="column.key === 'roleCodes'">
          <a-tag v-for="c in record.roleCodes" :key="c">{{ c }}</a-tag>
        </template>
        <template v-else-if="column.key === 'status'">
          {{ record.status === 1 ? '启用' : '禁用' }}
        </template>
        <template v-else-if="column.key === 'lastLoginAt'">
          {{ formatTime(record.lastLoginAt) }}
        </template>
        <template v-else-if="column.key === 'action'">
          <a-space>
            <a
              @click="
                () => {
                  pwdUser = record
                  newPassword = ''
                }
              "
            >
              重置密码
            </a>
            <a
              @click="
                () => {
                  roleUser = record
                  roleCodes = record.roleCodes || []
                }
              "
            >
              角色
            </a>
          </a-space>
        </template>
      </template>
    </a-table>

    <a-modal
      v-model:open="createOpen"
      title="新建用户"
      @ok="submitCreate"
    >
      <a-form ref="formRef" :model="createForm" layout="vertical">
        <a-form-item name="username" label="用户名" :rules="[{ required: true }]">
          <a-input v-model:value="createForm.username" />
        </a-form-item>
        <a-form-item name="password" label="密码" :rules="[{ required: true, min: 6 }]">
          <a-input-password v-model:value="createForm.password" />
        </a-form-item>
        <a-form-item name="realName" label="姓名">
          <a-input v-model:value="createForm.realName" />
        </a-form-item>
        <a-form-item name="email" label="邮箱">
          <a-input v-model:value="createForm.email" />
        </a-form-item>
        <a-form-item name="roleCodes" label="角色">
          <a-select v-model:value="createForm.roleCodes" mode="multiple" :options="roleOptions" />
        </a-form-item>
      </a-form>
    </a-modal>

    <a-modal
      :open="Boolean(pwdUser)"
      :title="pwdUser ? `重置 ${pwdUser.username} 的密码` : '重置密码'"
      @cancel="pwdUser = null"
      @ok="submitResetPwd"
    >
      <a-input-password v-model:value="newPassword" placeholder="新密码至少 6 位" />
    </a-modal>

    <a-modal
      :open="Boolean(roleUser)"
      title="分配角色"
      @cancel="roleUser = null"
      @ok="submitAssignRoles"
    >
      <a-select
        v-model:value="roleCodes"
        mode="multiple"
        style="width: 100%"
        :options="roleOptions"
      />
    </a-modal>
  </div>
</template>
