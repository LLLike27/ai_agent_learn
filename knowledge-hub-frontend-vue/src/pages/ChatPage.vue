<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useChat } from '@ai-sdk/vue'
import { DefaultChatTransport } from 'ai'
import { Empty, Modal, message } from 'ant-design-vue'
import { DeleteOutlined, DownOutlined, PlusOutlined } from '@ant-design/icons-vue'
import { aiApi } from '../api'
import { ApiError } from '../api/client'
import { getAccessToken } from '../auth'
import ChatMessageParts from '../components/ChatMessageParts.vue'
import { historyToUIMessages, type KhUIMessage } from '../components/chatTypes'
import type { ChatMessage, ChatSession } from '../types'
import { formatTime } from '../utils'

const CHAT_ID = 'kh-chat'

const route = useRoute()
const router = useRouter()

const sessionId = computed(() =>
  typeof route.query.session === 'string' && route.query.session
    ? route.query.session
    : undefined,
)

const sessions = ref<ChatSession[]>([])
const input = ref('')
const logRef = ref<HTMLDivElement | null>(null)
const showJump = ref(false)

let loadedSession: string | undefined
/** true 时流式输出自动滚到底；用户上滑后解开，避免抢滚动 */
let pinBottom = true
/** 程序滚动时忽略 onScroll，避免误判为用户离开底部 */
let autoScrolling = false
let scrollRaf: number | null = null
let touchY: number | null = null

const transport = new DefaultChatTransport<KhUIMessage>({
  api: '/api/ai/chat/stream',
  headers: () => {
    const token = getAccessToken()
    const headers: Record<string, string> = {}
    if (token) headers.Authorization = `Bearer ${token}`
    return headers
  },
})

const { messages, sendMessage, status, stop, error } = useChat<KhUIMessage>({
  id: CHAT_ID,
  transport,
  onData: (part) => {
    if (part.type !== 'data-session') return
    const nextId = part.data.sessionId
    if (!nextId || nextId === sessionId.value) return
    loadedSession = nextId
    void router.replace(`/chat?session=${nextId}`)
  },
  onFinish: () => {
    void loadSessions()
  },
  onError: (err) => {
    message.error(err.message || '请求失败')
  },
})

const streaming = computed(
  () => status.value === 'submitted' || status.value === 'streaming',
)
const busy = streaming

async function loadSessions() {
  try {
    const res = await aiApi.sessions()
    sessions.value = res.items
  } catch {
    /* 列表失败不挡问答 */
  }
}

onMounted(() => {
  void loadSessions()
})

watch(
  [sessionId, streaming],
  ([nextSession, isStreaming], _prev, onCleanup) => {
    if (isStreaming) return
    if (!nextSession) {
      if (loadedSession) {
        loadedSession = undefined
        messages.value = []
      }
      return
    }
    if (loadedSession === nextSession) return
    let cancelled = false
    onCleanup(() => {
      cancelled = true
    })
    loadedSession = nextSession
    aiApi
      .messages(nextSession)
      .then((rows: ChatMessage[]) => {
        if (cancelled) return
        messages.value = historyToUIMessages(rows)
      })
      .catch((err) => {
        if (!cancelled) {
          loadedSession = undefined
          message.error(err instanceof ApiError ? err.message : '加载会话失败')
          void router.replace('/chat')
        }
      })
  },
  { immediate: true },
)

function gapToBottom(el: HTMLElement) {
  return el.scrollHeight - el.scrollTop - el.clientHeight
}

function syncJumpButton() {
  const el = logRef.value
  const overflow = !!el && el.scrollHeight - el.clientHeight > 8
  const next = !pinBottom && overflow
  if (showJump.value !== next) showJump.value = next
}

function setPinned(next: boolean) {
  pinBottom = next
  if (!next && scrollRaf != null) {
    cancelAnimationFrame(scrollRaf)
    scrollRaf = null
  }
  syncJumpButton()
}

function scrollToBottom() {
  const el = logRef.value
  if (!el || !pinBottom) return
  autoScrolling = true
  el.scrollTop = el.scrollHeight
  requestAnimationFrame(() => {
    autoScrolling = false
  })
}

function onLogScroll() {
  if (autoScrolling) return
  const el = logRef.value
  if (!el) return
  setPinned(gapToBottom(el) < 48)
}

/** 滚轮向上立刻取消钉底；向下接近底部再钉回 */
function onLogWheel(e: WheelEvent) {
  if (e.deltaY < 0) {
    setPinned(false)
    return
  }
  const el = logRef.value
  if (el && gapToBottom(el) - e.deltaY < 48) setPinned(true)
}

function onLogTouchStart(e: TouchEvent) {
  touchY = e.touches[0]?.clientY ?? null
}

function onLogTouchMove(e: TouchEvent) {
  const y = e.touches[0]?.clientY
  if (touchY != null && y != null && y > touchY + 6) {
    setPinned(false)
  }
  touchY = y ?? null
}

function jumpToBottom() {
  setPinned(true)
  scrollToBottom()
}

watch([messages, status], () => {
  if (!pinBottom) return
  if (scrollRaf != null) cancelAnimationFrame(scrollRaf)
  scrollRaf = requestAnimationFrame(() => {
    scrollRaf = null
    scrollToBottom()
  })
})

onBeforeUnmount(() => {
  if (scrollRaf != null) {
    cancelAnimationFrame(scrollRaf)
    scrollRaf = null
  }
})

async function send() {
  const text = input.value.trim()
  if (!text || busy.value) return
  input.value = ''
  setPinned(true)
  await sendMessage({ text }, { body: { sessionId: sessionId.value } })
}

function switchSession(id?: string) {
  if (busy.value) {
    message.warning('请等待当前回答结束再切换会话')
    return
  }
  void router.push(id ? `/chat?session=${id}` : '/chat')
}

async function onNew() {
  if (busy.value) {
    message.warning('请等待当前回答结束再开新对话')
    return
  }
  try {
    const created = await aiApi.createSession()
    loadedSession = created.id
    messages.value = []
    void router.push(`/chat?session=${created.id}`)
    void loadSessions()
  } catch (err) {
    message.error(err instanceof ApiError ? err.message : '创建失败')
  }
}

function onRemove(id: string) {
  if (busy.value) {
    message.warning('请等待当前回答结束再删除')
    return
  }
  Modal.confirm({
    title: '确定删除对话？',
    content: '删除后，聊天记录将不可恢复。',
    okText: '删除',
    cancelText: '取消',
    okType: 'danger',
    centered: true,
    onOk: async () => {
      try {
        await aiApi.removeSession(id)
        if (sessionId.value === id) {
          loadedSession = undefined
          messages.value = []
          void router.push('/chat')
        }
        void loadSessions()
      } catch (err) {
        message.error(err instanceof ApiError ? err.message : '删除失败')
        throw err
      }
    },
  })
}
</script>

<template>
  <div class="kh-page kh-chat-layout">
    <aside class="kh-chat-sessions">
      <a-button type="primary" block :disabled="busy" @click="onNew">
        <template #icon>
          <PlusOutlined />
        </template>
        新对话
      </a-button>
      <div class="kh-chat-session-list">
        <a-empty
          v-if="sessions.length === 0"
          :image="Empty.PRESENTED_IMAGE_SIMPLE"
          description="还没有会话"
        />
        <div
          v-for="s in sessions"
          v-else
          :key="s.id"
          :class="[
            'kh-chat-session-item',
            { active: sessionId === s.id, disabled: busy },
          ]"
          @click="switchSession(s.id)"
        >
          <div class="kh-chat-session-title">{{ s.title }}</div>
          <div class="kh-chat-session-meta">
            <span>{{ formatTime(s.updatedAt) }}</span>
            <DeleteOutlined @click.stop="onRemove(s.id)" />
          </div>
        </div>
      </div>
    </aside>

    <div class="kh-chat-main">
      <a-typography-title :level="4" style="margin-top: 0">知识问答</a-typography-title>
      <a-typography-paragraph type="secondary">
        只会检索你有权限的文档（公开、所在团队、自己写的）。先识别意图，再按需检索知识库、图谱或联网；资料不切题时由助手改写问题再查。
      </a-typography-paragraph>

      <div class="kh-chat-log-wrap">
        <div
          ref="logRef"
          class="kh-chat-log"
          @scroll="onLogScroll"
          @wheel="onLogWheel"
          @touchstart="onLogTouchStart"
          @touchmove="onLogTouchMove"
        >
          <a-empty
            v-if="messages.length === 0"
            :image="Empty.PRESENTED_IMAGE_SIMPLE"
            description="输入问题开始一段对话"
          />
          <template v-else>
            <div
              v-for="(m, i) in messages"
              :key="m.id"
              :class="['kh-bubble', m.role]"
            >
              <ChatMessageParts
                :message-id="m.id"
                :parts="m.parts"
                :role="m.role"
                :show-sources="!(streaming && m.role === 'assistant' && i === messages.length - 1)"
              />
            </div>
          </template>
          <div v-if="error" class="kh-chat-error">{{ error.message }}</div>
        </div>

        <a-button
          v-if="showJump"
          class="kh-chat-jump"
          size="small"
          @click="jumpToBottom"
        >
          <template #icon>
            <DownOutlined />
          </template>
          回到底部
        </a-button>
      </div>

      <a-space-compact style="width: 100%">
        <a-input
          v-model:value="input"
          size="large"
          placeholder="例如：上线前如何做金丝雀验证？"
          :disabled="busy"
          @press-enter="send"
        />
        <a-button v-if="streaming" size="large" @click="stop">停止</a-button>
        <a-button v-else type="primary" size="large" @click="send">发送</a-button>
      </a-space-compact>
    </div>
  </div>
</template>
