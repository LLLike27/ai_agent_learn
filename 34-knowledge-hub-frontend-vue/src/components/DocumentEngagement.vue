<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { message, type FormInstance } from 'ant-design-vue'
import {
  LikeFilled,
  LikeOutlined,
  ShareAltOutlined,
  StarFilled,
  StarOutlined,
} from '@ant-design/icons-vue'
import { documentApi } from '../api'
import { ApiError } from '../api/client'
import { useAuth } from '../auth'
import type { CommentItem, DocumentItem, ShareLink } from '../types'
import { canWriteDocument, formatTime, isAdmin } from '../utils'

const props = defineProps<{
  doc: DocumentItem
}>()

const emit = defineEmits<{
  change: [next: DocumentItem]
}>()

const user = useAuth()
const comments = ref<CommentItem[]>([])
const content = ref('')
const replyTo = ref<CommentItem | null>(null)
const shareOpen = ref(false)
const shares = ref<ShareLink[]>([])
const shareFormRef = ref<FormInstance>()
const shareForm = reactive<{ password?: string; expireDays?: number }>({
  password: '',
  expireDays: undefined,
})
const origin = window.location.origin

const writable = computed(() => canWriteDocument(user.value, props.doc))

async function loadComments() {
  try {
    comments.value = await documentApi.comments(props.doc.id)
  } catch (error) {
    message.error(error instanceof ApiError ? error.message : '评论加载失败')
  }
}

watch(
  () => props.doc.id,
  () => {
    void loadComments()
  },
  { immediate: true },
)

const threaded = computed(() => {
  const replies = new Map<string, CommentItem[]>()
  const roots: CommentItem[] = []
  for (const item of comments.value) {
    if (item.parentId) {
      const list = replies.get(item.parentId) ?? []
      list.push(item)
      replies.set(item.parentId, list)
    } else {
      roots.push(item)
    }
  }
  return roots.map((item) => ({ ...item, replies: replies.get(item.id) ?? [] }))
})

async function handleToggleLike() {
  try {
    const res = await documentApi.toggleLike(props.doc.id)
    emit('change', { ...props.doc, liked: res.liked, likeCount: res.likeCount })
  } catch (error) {
    message.error(error instanceof ApiError ? error.message : '操作失败')
  }
}

async function handleToggleFavorite() {
  try {
    const res = await documentApi.toggleFavorite(props.doc.id)
    emit('change', {
      ...props.doc,
      favorited: res.favorited,
      favouriteCount: res.favouriteCount,
    })
  } catch (error) {
    message.error(error instanceof ApiError ? error.message : '操作失败')
  }
}

async function openShareModal() {
  shareOpen.value = true
  if (writable.value) {
    try {
      shares.value = await documentApi.shares(props.doc.id)
    } catch {
      shares.value = []
    }
  }
}

async function submitComment() {
  const text = content.value.trim()
  if (!text) return
  try {
    const res = await documentApi.addComment(props.doc.id, text, replyTo.value?.id)
    comments.value = [...comments.value, res.comment]
    emit('change', { ...props.doc, commentCount: res.commentCount })
    content.value = ''
    replyTo.value = null
  } catch (error) {
    message.error(error instanceof ApiError ? error.message : '评论失败')
  }
}

async function removeComment(commentId: string, isRoot: boolean) {
  try {
    const res = await documentApi.removeComment(props.doc.id, commentId)
    comments.value = isRoot
      ? comments.value.filter((row) => row.id !== commentId && row.parentId !== commentId)
      : comments.value.filter((row) => row.id !== commentId)
    emit('change', { ...props.doc, commentCount: res.commentCount })
  } catch (error) {
    message.error(error instanceof ApiError ? error.message : '删除失败')
  }
}

async function handleCreateShare() {
  try {
    const created = await documentApi.createShare(props.doc.id, {
      password: shareForm.password?.trim() || undefined,
      expireDays: shareForm.expireDays,
    })
    shares.value = [created, ...shares.value]
    const url = `${window.location.origin}/share/${created.code}`
    await navigator.clipboard.writeText(url).catch(() => undefined)
    message.success('已创建，链接已复制')
    shareForm.password = ''
    shareForm.expireDays = undefined
    shareFormRef.value?.resetFields()
  } catch (error) {
    message.error(error instanceof ApiError ? error.message : '创建失败')
  }
}

function copyShareUrl(code: string) {
  const url = `${window.location.origin}/share/${code}`
  void navigator.clipboard.writeText(url)
  message.success('已复制')
}

async function revokeShare(shareId: string) {
  try {
    await documentApi.revokeShare(props.doc.id, shareId)
    shares.value = shares.value.filter((row) => row.id !== shareId)
  } catch (error) {
    message.error(error instanceof ApiError ? error.message : '关闭失败')
  }
}
</script>

<template>
  <div style="margin-top: 24px">
    <a-space wrap>
      <a-button :type="doc.liked ? 'primary' : 'default'" @click="handleToggleLike">
        <template #icon>
          <LikeFilled v-if="doc.liked" />
          <LikeOutlined v-else />
        </template>
        {{ doc.liked ? '已赞' : '点赞' }} {{ doc.likeCount ?? 0 }}
      </a-button>
      <a-button :type="doc.favorited ? 'primary' : 'default'" @click="handleToggleFavorite">
        <template #icon>
          <StarFilled v-if="doc.favorited" />
          <StarOutlined v-else />
        </template>
        {{ doc.favorited ? '已收藏' : '收藏' }} {{ doc.favouriteCount ?? 0 }}
      </a-button>
      <a-button v-if="doc.status === 1" @click="openShareModal">
        <template #icon>
          <ShareAltOutlined />
        </template>
        分享
      </a-button>
    </a-space>

    <a-typography-title :level="5" style="margin-top: 28px">
      评论 {{ doc.commentCount ?? comments.length }}
    </a-typography-title>
    <a-textarea
      v-model:value="content"
      :rows="3"
      :placeholder="replyTo ? `回复 ${replyTo.userName}` : '写下评论'"
    />
    <a-space style="margin-top: 8px">
      <a-button type="primary" @click="submitComment">发表</a-button>
      <a-button v-if="replyTo" @click="replyTo = null">取消回复</a-button>
    </a-space>

    <a-list
      style="margin-top: 16px"
      :data-source="threaded"
      :locale="{ emptyText: '还没有评论' }"
    >
      <template #renderItem="{ item }">
        <a-list-item>
          <template #actions>
            <a @click="replyTo = item">回复</a>
            <a
              v-if="item.userId === user?.userId || isAdmin(user)"
              @click="removeComment(item.id, true)"
            >
              删除
            </a>
          </template>
          <a-list-item-meta>
            <template #title>
              <a-space>
                <span>{{ item.userName }}</span>
                <a-typography-text type="secondary">
                  {{ formatTime(item.createdAt) }}
                </a-typography-text>
              </a-space>
            </template>
            <template #description>
              <div>
                <div>{{ item.content }}</div>
                <div
                  v-for="reply in item.replies"
                  :key="reply.id"
                  style="margin-top: 8px; padding-left: 12px"
                >
                  <a-space>
                    <a-typography-text strong>{{ reply.userName }}</a-typography-text>
                    <a-typography-text type="secondary">
                      {{ formatTime(reply.createdAt) }}
                    </a-typography-text>
                    <a
                      v-if="reply.userId === user?.userId || isAdmin(user)"
                      @click="removeComment(reply.id, false)"
                    >
                      删除
                    </a>
                  </a-space>
                  <div>{{ reply.content }}</div>
                </div>
              </div>
            </template>
          </a-list-item-meta>
        </a-list-item>
      </template>
    </a-list>

    <a-modal
      v-model:open="shareOpen"
      title="分享文档"
      :footer="null"
      destroy-on-close
    >
      <a-form
        v-if="writable"
        ref="shareFormRef"
        :model="shareForm"
        layout="vertical"
        @finish="handleCreateShare"
      >
        <a-form-item name="password" label="访问密码">
          <a-input-password v-model:value="shareForm.password" placeholder="不填则无需密码" />
        </a-form-item>
        <a-form-item name="expireDays" label="有效天数">
          <a-select
            v-model:value="shareForm.expireDays"
            allow-clear
            placeholder="不选则长期有效"
            :options="[
              { value: 1, label: '1 天' },
              { value: 7, label: '7 天' },
              { value: 30, label: '30 天' },
            ]"
          />
        </a-form-item>
        <a-button type="primary" html-type="submit">生成链接</a-button>
      </a-form>
      <a-typography-paragraph v-else type="secondary">
        只有作者或管理员可以创建分享。
      </a-typography-paragraph>

      <a-list
        style="margin-top: 16px"
        :data-source="shares"
        :locale="{ emptyText: '还没有分享链接' }"
      >
        <template #renderItem="{ item }">
          <a-list-item>
            <template v-if="writable" #actions>
              <a @click="copyShareUrl(item.code)">复制</a>
              <a @click="revokeShare(item.id)">关闭</a>
            </template>
            <div>
              <div>{{ `${origin}/share/${item.code}` }}</div>
              <a-typography-text type="secondary">
                {{ item.needPassword ? '需要密码' : '无密码' }}
                {{ item.expireAt ? ` · ${formatTime(item.expireAt)} 到期` : ' · 长期有效' }}
              </a-typography-text>
            </div>
          </a-list-item>
        </template>
      </a-list>
    </a-modal>
  </div>
</template>
