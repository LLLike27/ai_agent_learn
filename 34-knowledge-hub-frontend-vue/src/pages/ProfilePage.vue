<script setup lang="ts">
import { reactive, ref, watch } from 'vue'
import { message, type FormInstance } from 'ant-design-vue'
import { teamApi, userApi } from '../api'
import { ApiError } from '../api/client'
import { updateUser, useAuth } from '../auth'
import type { TeamItem, UserStats } from '../types'

const user = useAuth()
const stats = ref<UserStats | null>(null)
const teams = ref<TeamItem[]>([])
const pwdFormRef = ref<FormInstance>()

const profileForm = reactive<{ realName?: string; email?: string }>({
  realName: undefined,
  email: undefined,
})

const pwdForm = reactive({
  oldPassword: '',
  newPassword: '',
})

watch(
  user,
  (u) => {
    userApi
      .stats()
      .then((res) => {
        stats.value = res
      })
      .catch(() => undefined)
    teamApi
      .mine()
      .then((res) => {
        teams.value = res
      })
      .catch(() => undefined)
    profileForm.realName = u?.realName ?? undefined
    profileForm.email = u?.email ?? undefined
  },
  { immediate: true },
)

async function saveProfile() {
  try {
    await userApi.updateMe({
      realName: profileForm.realName,
      email: profileForm.email,
    })
    if (user.value) {
      updateUser({
        ...user.value,
        realName: profileForm.realName,
        email: profileForm.email,
      })
    }
    message.success('已更新')
  } catch (error) {
    message.error(error instanceof ApiError ? error.message : '更新失败')
  }
}

async function changePassword() {
  try {
    await userApi.changePassword(pwdForm.oldPassword, pwdForm.newPassword)
    message.success('密码已修改')
    pwdForm.oldPassword = ''
    pwdForm.newPassword = ''
    pwdFormRef.value?.resetFields()
  } catch (error) {
    message.error(error instanceof ApiError ? error.message : '修改失败')
  }
}
</script>

<template>
  <div class="kh-page">
    <a-row :gutter="16">
      <a-col :span="8">
        <a-statistic title="我的文档" :value="stats?.documentCount ?? 0" />
      </a-col>
      <a-col :span="8">
        <a-statistic title="浏览" :value="stats?.viewCount ?? 0" />
      </a-col>
      <a-col :span="8">
        <a-statistic title="点赞" :value="stats?.likeCount ?? 0" />
      </a-col>
    </a-row>

    <a-card title="资料" style="margin-top: 24px">
      <a-form
        :model="profileForm"
        layout="vertical"
        style="max-width: 420px"
        @finish="saveProfile"
      >
        <a-form-item label="用户名">
          <a-input disabled :value="user?.username" />
        </a-form-item>
        <a-form-item label="所在团队">
          <div v-if="teams.length">
            <a-tag v-for="team in teams" :key="team.id">{{ team.teamName }}</a-tag>
          </div>
          <span v-else style="color: #8c8c8c">暂未加入团队</span>
        </a-form-item>
        <a-form-item name="realName" label="姓名">
          <a-input v-model:value="profileForm.realName" />
        </a-form-item>
        <a-form-item name="email" label="邮箱">
          <a-input v-model:value="profileForm.email" />
        </a-form-item>
        <a-button type="primary" html-type="submit">保存资料</a-button>
      </a-form>
    </a-card>

    <a-card title="修改密码" style="margin-top: 16px">
      <a-form
        ref="pwdFormRef"
        :model="pwdForm"
        layout="vertical"
        style="max-width: 420px"
        @finish="changePassword"
      >
        <a-form-item name="oldPassword" label="原密码" :rules="[{ required: true }]">
          <a-input-password v-model:value="pwdForm.oldPassword" />
        </a-form-item>
        <a-form-item name="newPassword" label="新密码" :rules="[{ required: true, min: 6 }]">
          <a-input-password v-model:value="pwdForm.newPassword" />
        </a-form-item>
        <a-button type="primary" html-type="submit">修改密码</a-button>
      </a-form>
    </a-card>
  </div>
</template>
