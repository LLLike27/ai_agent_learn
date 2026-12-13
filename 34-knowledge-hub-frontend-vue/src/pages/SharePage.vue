<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { message } from 'ant-design-vue'
import { shareApi } from '../api'
import { ApiError } from '../api/client'
import BrandLogo from '../components/BrandLogo.vue'
import DocumentMarkdown from '../components/DocumentMarkdown.vue'

const route = useRoute()
const code = computed(() => String(route.params.code || ''))
const title = ref('')
const needPassword = ref(false)
const content = ref<string | null>(null)
const summary = ref<string | null>(null)
const loading = ref(true)
const error = ref('')
const formState = reactive({ password: '' })

watch(
  code,
  async (c) => {
    loading.value = true
    error.value = ''
    content.value = null
    summary.value = null
    try {
      const preview = await shareApi.preview(c)
      title.value = preview.title
      needPassword.value = preview.needPassword
      if (!preview.needPassword) {
        const doc = await shareApi.access(c)
        content.value = doc.content
        summary.value = doc.summary ?? null
      }
    } catch (err) {
      error.value = err instanceof ApiError ? err.message : '分享不可用'
    } finally {
      loading.value = false
    }
  },
  { immediate: true },
)

async function openShare() {
  try {
    const doc = await shareApi.access(code.value, formState.password)
    title.value = doc.title
    summary.value = doc.summary ?? null
    content.value = doc.content
  } catch (err) {
    message.error(err instanceof ApiError ? err.message : '无法打开')
  }
}
</script>

<template>
  <div class="kh-login">
    <a-card class="kh-login-card" style="width: 860px; max-width: 92vw">
      <div class="kh-login-title">
        <BrandLogo :size="36" />
        <h1>{{ title || '文档分享' }}</h1>
      </div>
      <a-spin v-if="loading" />
      <a-typography-text v-if="error" type="danger">{{ error }}</a-typography-text>
      <a-form
        v-if="!loading && needPassword && content == null && !error"
        :model="formState"
        layout="vertical"
        @finish="openShare"
      >
        <a-form-item name="password" label="访问密码" :rules="[{ required: true }]">
          <a-input-password v-model:value="formState.password" />
        </a-form-item>
        <a-button type="primary" html-type="submit">打开</a-button>
      </a-form>
      <template v-if="content != null">
        <a-typography-paragraph v-if="summary" type="secondary">
          {{ summary }}
        </a-typography-paragraph>
        <DocumentMarkdown :content="content" />
      </template>
    </a-card>
  </div>
</template>
