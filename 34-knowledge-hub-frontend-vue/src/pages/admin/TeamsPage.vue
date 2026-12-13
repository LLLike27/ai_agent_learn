<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { message, type FormInstance, type TablePaginationConfig } from 'ant-design-vue'
import { teamApi, userApi } from '../../api'
import { ApiError } from '../../api/client'
import type { TeamItem } from '../../types'

interface MemberRow {
  userId: string
  username: string
  realName?: string
  memberRole?: string
}

const items = ref<TeamItem[]>([])
const total = ref(0)
const page = ref(1)
const keyword = ref('')
const open = ref(false)
const editing = ref<TeamItem | null>(null)
const leaderOptions = ref<{ value: string; label: string }[]>([])
const searchingLeader = ref(false)
const membersFor = ref<TeamItem | null>(null)
const members = ref<MemberRow[]>([])
const selectedUserId = ref<string | undefined>(undefined)
const userOptions = ref<{ value: string; label: string }[]>([])
const searching = ref(false)
const formRef = ref<FormInstance>()

const formState = reactive<{
  teamName: string
  teamCode?: string
  description?: string
  leaderId?: string
}>({
  teamName: '',
  teamCode: undefined,
  description: undefined,
  leaderId: undefined,
})

const columns = [
  { title: '名称', dataIndex: 'teamName', key: 'teamName' },
  { title: '编码', dataIndex: 'teamCode', key: 'teamCode' },
  { title: '负责人', dataIndex: 'leaderName', key: 'leaderName' },
  { title: '说明', dataIndex: 'description', key: 'description' },
  { title: '成员数', dataIndex: 'memberCount', key: 'memberCount' },
  { title: '操作', key: 'action', width: 140 },
]

const memberColumns = [
  { title: '用户名', dataIndex: 'username', key: 'username' },
  { title: '姓名', dataIndex: 'realName', key: 'realName' },
  { title: '角色', dataIndex: 'memberRole', key: 'memberRole' },
  { title: '操作', key: 'action', width: 80 },
]

const pagination = computed<TablePaginationConfig>(() => ({
  current: page.value,
  pageSize: 10,
  total: total.value,
}))

async function load(nextPage = page.value) {
  try {
    const res = await teamApi.page({
      page: nextPage,
      pageSize: 10,
      keyword: keyword.value.trim() || undefined,
    })
    items.value = res.items
    total.value = res.total
    page.value = nextPage
  } catch (error) {
    message.error(error instanceof ApiError ? error.message : '加载失败')
  }
}

async function loadMembers(teamId: string) {
  const rows = (await teamApi.members(teamId)) as MemberRow[]
  members.value = rows
  items.value = items.value.map((team) =>
    team.id === teamId ? { ...team, memberCount: rows.length } : team,
  )
  return rows
}

async function searchLeaderUsers(query: string) {
  const kw = query.trim()
  if (!kw) {
    if (editing.value?.leaderId) {
      leaderOptions.value = [
        {
          value: editing.value.leaderId,
          label: editing.value.leaderName || editing.value.leaderId,
        },
      ]
    } else {
      leaderOptions.value = []
    }
    return
  }
  searchingLeader.value = true
  try {
    const res = await userApi.page({ keyword: kw, page: 1, pageSize: 20 })
    leaderOptions.value = res.items.map((user) => ({
      value: user.id,
      label: user.realName ? `${user.realName}（${user.username}）` : user.username,
    }))
  } catch (error) {
    message.error(error instanceof ApiError ? error.message : '搜索用户失败')
  } finally {
    searchingLeader.value = false
  }
}

async function searchUsers(query: string) {
  const kw = query.trim().toLowerCase()
  if (!kw) {
    userOptions.value = []
    return
  }
  searching.value = true
  try {
    const res = await userApi.page({
      keyword: query.trim(),
      page: 1,
      pageSize: 20,
    })
    const taken = new Set(members.value.map((row) => row.userId))
    userOptions.value = res.items
      .filter((user) => !taken.has(user.id) && user.username.toLowerCase().includes(kw))
      .map((user) => ({
        value: user.id,
        label: user.realName ? `${user.username}（${user.realName}）` : user.username,
      }))
  } catch (error) {
    message.error(error instanceof ApiError ? error.message : '搜索用户失败')
  } finally {
    searching.value = false
  }
}

onMounted(() => void load(1))

function openCreate() {
  editing.value = null
  leaderOptions.value = []
  formState.teamName = ''
  formState.teamCode = undefined
  formState.description = undefined
  formState.leaderId = undefined
  formRef.value?.resetFields()
  open.value = true
}

function openEdit(row: TeamItem) {
  editing.value = row
  leaderOptions.value = row.leaderId
    ? [{ value: row.leaderId, label: row.leaderName || row.leaderId }]
    : []
  formState.teamName = row.teamName
  formState.teamCode = row.teamCode ?? undefined
  formState.description = row.description ?? undefined
  formState.leaderId = row.leaderId ?? undefined
  open.value = true
}

async function openMembers(row: TeamItem) {
  membersFor.value = row
  selectedUserId.value = undefined
  userOptions.value = []
  try {
    await loadMembers(row.id)
  } catch (error) {
    message.error(error instanceof ApiError ? error.message : '加载成员失败')
  }
}

async function submitForm() {
  try {
    await formRef.value?.validate()
  } catch {
    return
  }
  try {
    const payload = {
      teamName: formState.teamName,
      teamCode: formState.teamCode,
      description: formState.description,
      leaderId: formState.leaderId || null,
    }
    if (editing.value) {
      await teamApi.update(editing.value.id, payload)
      message.success('已保存')
    } else {
      await teamApi.create(payload)
      message.success('已创建')
    }
    open.value = false
    formRef.value?.resetFields()
    void load(editing.value ? page.value : 1)
  } catch (error) {
    message.error(error instanceof ApiError ? error.message : '保存失败')
  }
}

async function clearLeader() {
  if (!membersFor.value) return
  try {
    await teamApi.update(membersFor.value.id, { leaderId: null })
    membersFor.value = { ...membersFor.value, leaderId: null, leaderName: null }
    void load()
    message.success('已清空负责人')
  } catch (error) {
    message.error(error instanceof ApiError ? error.message : '操作失败')
  }
}

async function addMember() {
  if (!membersFor.value || !selectedUserId.value) {
    message.warning('请先按用户名搜索并选择成员')
    return
  }
  try {
    await teamApi.addMembers(membersFor.value.id, [selectedUserId.value])
    await loadMembers(membersFor.value.id)
    selectedUserId.value = undefined
    userOptions.value = []
    message.success('已添加')
  } catch (error) {
    message.error(error instanceof ApiError ? error.message : '添加失败')
  }
}

async function kickMember(userId: string) {
  if (!membersFor.value) return
  const isLeader = userId === membersFor.value.leaderId
  try {
    await teamApi.removeMembers(membersFor.value.id, [userId])
    await loadMembers(membersFor.value.id)
    if (isLeader) {
      membersFor.value = { ...membersFor.value, leaderId: null, leaderName: null }
      void load()
    }
    message.success('已移出')
  } catch (error) {
    message.error(error instanceof ApiError ? error.message : '移出失败')
  }
}

function onTableChange(pag: TablePaginationConfig) {
  void load(pag.current ?? 1)
}
</script>

<template>
  <div class="kh-page">
    <a-space style="margin-bottom: 16px">
      <a-input v-model:value="keyword" placeholder="团队名称" @press-enter="load(1)" />
      <a-button @click="load(1)">查询</a-button>
      <a-button type="primary" @click="openCreate">新建团队</a-button>
    </a-space>

    <a-table
      row-key="id"
      :data-source="items"
      :columns="columns"
      :pagination="pagination"
      @change="onTableChange"
    >
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'leaderName'">
          {{ record.leaderName || '-' }}
        </template>
        <template v-else-if="column.key === 'action'">
          <a-space>
            <a @click="openEdit(record)">编辑</a>
            <a @click="openMembers(record)">成员</a>
          </a-space>
        </template>
      </template>
    </a-table>

    <a-modal
      v-model:open="open"
      :title="editing ? '编辑团队' : '新建团队'"
      destroy-on-close
      @ok="submitForm"
    >
      <a-form ref="formRef" :model="formState" layout="vertical">
        <a-form-item name="teamName" label="名称" :rules="[{ required: true }]">
          <a-input v-model:value="formState.teamName" />
        </a-form-item>
        <a-form-item name="teamCode" label="编码">
          <a-input v-model:value="formState.teamCode" />
        </a-form-item>
        <a-form-item name="leaderId" label="负责人">
          <a-select
            v-model:value="formState.leaderId"
            show-search
            allow-clear
            :filter-option="false"
            placeholder="输入用户名或姓名搜索（可选）"
            :options="leaderOptions"
            :loading="searchingLeader"
            :not-found-content="searchingLeader ? '搜索中…' : '输入关键词搜索用户'"
            @search="searchLeaderUsers"
          />
        </a-form-item>
        <a-form-item name="description" label="说明">
          <a-input v-model:value="formState.description" />
        </a-form-item>
      </a-form>
    </a-modal>

    <a-modal
      :open="Boolean(membersFor)"
      :title="membersFor ? `成员：${membersFor.teamName}` : '成员'"
      :footer="null"
      :width="640"
      @cancel="membersFor = null"
    >
      <div
        v-if="membersFor?.leaderId"
        style="
          margin-bottom: 12px;
          padding: 8px 12px;
          background: #fafafa;
          border-radius: 6px;
          display: flex;
          align-items: center;
          justify-content: space-between;
        "
      >
        <span>
          当前负责人：<b>{{ membersFor.leaderName || membersFor.leaderId }}</b>
        </span>
        <a-popconfirm title="确定清空该团队负责人？" @confirm="clearLeader">
          <a>清空负责人</a>
        </a-popconfirm>
      </div>

      <a-space style="margin-bottom: 12px" wrap>
        <a-select
          v-model:value="selectedUserId"
          show-search
          allow-clear
          :filter-option="false"
          placeholder="按用户名搜索"
          :options="userOptions"
          :loading="searching"
          style="width: 280px"
          :not-found-content="searching ? '搜索中…' : '输入用户名搜索'"
          @search="searchUsers"
        />
        <a-button type="primary" @click="addMember">添加</a-button>
      </a-space>

      <a-table
        row-key="userId"
        :data-source="members"
        :columns="memberColumns"
        :pagination="false"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'memberRole'">
            <a-space :size="4">
              <span>{{ record.memberRole }}</span>
              <a-tag v-if="record.userId === membersFor?.leaderId" color="blue">
                负责人
              </a-tag>
            </a-space>
          </template>
          <template v-else-if="column.key === 'action'">
            <a-popconfirm
              :title="
                record.userId === membersFor?.leaderId
                  ? `确定将 ${record.username} 移出团队？移出后将清空团队负责人`
                  : `确定将 ${record.username} 移出团队？`
              "
              ok-text="踢出"
              ok-type="danger"
              cancel-text="取消"
              @confirm="kickMember(record.userId)"
            >
              <a style="color: #ff4d4f">踢出</a>
            </a-popconfirm>
          </template>
        </template>
      </a-table>
    </a-modal>
  </div>
</template>
