<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { message, type FormInstance } from 'ant-design-vue'
import { notificationApi, userApi } from '../../api'
import { ApiError } from '../../api/client'
import type { UserVO } from '../../types'

const users = ref<UserVO[]>([])
const formRef = ref<FormInstance>()

const formState = reactive<{
  title: string
  content: string
  userIds?: string[]
}>({
  title: '',
  content: '',
  userIds: undefined,
})

const userOptions = computed(() =>
  users.value.map((user) => ({
    value: user.id,
    label: user.realName ? `${user.realName}（${user.username}）` : user.username,
  })),
)

onMounted(() => {
  userApi
    .page({ page: 1, pageSize: 100, status: 1 })
    .then((res) => {
      users.value = res.items
    })
    .catch(() => undefined)
})

async function onFinish() {
  try {
    const res = await notificationApi.broadcast({
      title: formState.title,
      content: formState.content,
      userIds: formState.userIds?.length ? formState.userIds : undefined,
    })
    message.success(`已发送给 ${res.count} 人`)
    formState.title = ''
    formState.content = ''
    formState.userIds = undefined
    formRef.value?.resetFields()
  } catch (error) {
    message.error(error instanceof ApiError ? error.message : '发送失败')
  }
}
</script>

<template>
  <div class="kh-page">
    <h2 style="margin-top: 0">发送站内通知</h2>
    <p class="kh-access-hint">不选接收人时，发给所有启用中的用户。</p>
    <a-form
      ref="formRef"
      :model="formState"
      layout="vertical"
      style="max-width: 640px"
      @finish="onFinish"
    >
      <a-form-item name="title" label="标题" :rules="[{ required: true, message: '请填写标题' }]">
        <a-input v-model:value="formState.title" :maxlength="100" />
      </a-form-item>
      <a-form-item name="content" label="内容" :rules="[{ required: true, message: '请填写内容' }]">
        <a-textarea v-model:value="formState.content" :rows="5" :maxlength="2000" />
      </a-form-item>
      <a-form-item name="userIds" label="接收人">
        <a-select
          v-model:value="formState.userIds"
          mode="multiple"
          allow-clear
          placeholder="不选则发给所有人"
          option-filter-prop="label"
          :options="userOptions"
        />
      </a-form-item>
      <a-button type="primary" html-type="submit">发送</a-button>
    </a-form>
  </div>
</template>
