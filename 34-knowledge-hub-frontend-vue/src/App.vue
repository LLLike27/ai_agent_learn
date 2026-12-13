<script setup lang="ts">
import { watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import zhCN from 'ant-design-vue/es/locale/zh_CN'
import { useAuth } from './auth'

const user = useAuth()
const route = useRoute()
const router = useRouter()

watch(user, (next) => {
  if (!next && !route.meta.public) {
    void router.replace('/login')
  }
})
</script>

<template>
  <a-config-provider
    :locale="zhCN"
    :theme="{
      token: {
        colorPrimary: '#1677ff',
        borderRadius: 6,
      },
    }"
  >
    <router-view />
  </a-config-provider>
</template>
