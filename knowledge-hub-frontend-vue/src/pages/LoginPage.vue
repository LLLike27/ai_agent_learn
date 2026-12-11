<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { message } from 'ant-design-vue'
import { authApi } from '../api'
import { ApiError } from '../api/client'
import { setAuth } from '../auth'
import BrandLogo from '../components/BrandLogo.vue'

const router = useRouter()
const loading = ref(false)
const formState = reactive({
  username: 'user',
  password: '123456',
})

async function onFinish(values: { username: string; password: string }) {
  loading.value = true
  try {
    const result = await authApi.login(values.username, values.password)
    setAuth({
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
      user: result.userInfo,
    })
    void router.replace('/dashboard')
  } catch (error) {
    message.error(error instanceof ApiError ? error.message : '登录失败')
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="kh-login">
    <a-card class="kh-login-card">
      <div class="kh-login-title">
        <BrandLogo :size="40" />
        <h1>Knowledge Hub</h1>
        <p>登录后使用文档、检索、问答与图谱</p>
      </div>
      <a-form :model="formState" layout="vertical" @finish="onFinish">
        <a-form-item name="username" label="用户名" :rules="[{ required: true }]">
          <a-input v-model:value="formState.username" size="large" placeholder="用户名" />
        </a-form-item>
        <a-form-item name="password" label="密码" :rules="[{ required: true }]">
          <a-input-password v-model:value="formState.password" size="large" placeholder="密码" />
        </a-form-item>
        <a-button type="primary" html-type="submit" size="large" block :loading="loading">
          登录
        </a-button>
      </a-form>
    </a-card>
  </div>
</template>
