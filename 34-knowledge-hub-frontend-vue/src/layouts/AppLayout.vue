<script setup lang="ts">
import { computed, h, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { theme, type ItemType } from 'ant-design-vue'
import {
  ApartmentOutlined,
  BellOutlined,
  ClusterOutlined,
  FileTextOutlined,
  HomeOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  MessageOutlined,
  ReadOutlined,
  SafetyCertificateOutlined,
  SearchOutlined,
  SettingOutlined,
  TeamOutlined,
  UserOutlined,
} from '@ant-design/icons-vue'
import { authApi, notificationApi, teamApi } from '../api'
import { clearAuth, updateUser, useAuth } from '../auth'
import BrandLogo from '../components/BrandLogo.vue'
import type { TeamItem } from '../types'
import { can, displayName, isAdmin, isReviewer } from '../utils'

const user = useAuth()
const router = useRouter()
const route = useRoute()
const collapsed = ref(false)
const myTeams = ref<TeamItem[]>([])
const unread = ref(0)
const { token } = theme.useToken()

function loadUnread() {
  notificationApi
    .unreadCount()
    .then((res) => {
      unread.value = res.count
    })
    .catch(() => undefined)
}

let timer: number | undefined

onMounted(() => {
  authApi.me().then(updateUser).catch(() => undefined)
  teamApi
    .mine()
    .then((res) => {
      myTeams.value = res
    })
    .catch(() => undefined)
  loadUnread()
  timer = window.setInterval(loadUnread, 30000)
})

watch(
  () => route.path,
  () => {
    loadUnread()
  },
)

onBeforeUnmount(() => {
  if (timer !== undefined) window.clearInterval(timer)
})

const topKey = computed(() => {
  const path = route.path
  if (
    path.startsWith('/documents') ||
    path.startsWith('/favorites') ||
    path.startsWith('/admin/reviews')
  ) {
    return '/documents'
  }
  if (path.startsWith('/search')) return '/search'
  if (path.startsWith('/chat')) return '/chat'
  if (path.startsWith('/graph')) return '/graph'
  if (path.startsWith('/profile')) return '/profile'
  if (path.startsWith('/notifications')) return '/notifications'
  if (path.startsWith('/admin')) return '/admin'
  return '/dashboard'
})

const topItems = computed<ItemType[]>(() => {
  const items: ItemType[] = [
    { key: '/dashboard', label: '首页大盘', icon: () => h(HomeOutlined) },
  ]
  if (can(user.value, 'document:list')) {
    items.push({ key: '/documents', label: '文档管理', icon: () => h(FileTextOutlined) })
  }
  if (can(user.value, 'search')) {
    items.push({ key: '/search', label: '文档搜索', icon: () => h(SearchOutlined) })
    items.push({ key: '/chat', label: 'AI智能问答', icon: () => h(MessageOutlined) })
    items.push({ key: '/graph', label: '知识图谱', icon: () => h(ClusterOutlined) })
  }
  if (can(user.value, 'profile')) {
    items.push({ key: '/profile', label: '个人中心', icon: () => h(UserOutlined) })
  }
  if (isAdmin(user.value)) {
    items.push({ key: '/admin/users', label: '系统管理', icon: () => h(SettingOutlined) })
  }
  return items
})

const side = computed<{ title: string; items: ItemType[] }>(() => {
  if (topKey.value === '/documents') {
    const items: ItemType[] = [
      { key: '/documents', icon: () => h(ReadOutlined), label: '可见文档' },
      { key: '/documents/mine', icon: () => h(FileTextOutlined), label: '我的文档' },
      { key: '/favorites', icon: () => h(ReadOutlined), label: '我的收藏' },
      { key: '/documents/new', icon: () => h(FileTextOutlined), label: '新建文档' },
    ]
    if (isReviewer(user.value)) {
      items.push({ key: '/admin/reviews', icon: () => h(BellOutlined), label: '审核工作台' })
    }
    return { title: '文档管理', items }
  }
  if (topKey.value === '/search') {
    return {
      title: '文档搜索',
      items: [{ key: '/search', icon: () => h(SearchOutlined), label: '全文检索' }],
    }
  }
  if (topKey.value === '/chat') {
    return {
      title: 'AI智能问答',
      items: [{ key: '/chat', icon: () => h(MessageOutlined), label: '知识问答' }],
    }
  }
  if (topKey.value === '/graph') {
    return {
      title: '知识图谱',
      items: [{ key: '/graph', icon: () => h(ApartmentOutlined), label: '全景图谱' }],
    }
  }
  if (topKey.value === '/profile') {
    return {
      title: '个人中心',
      items: [{ key: '/profile', icon: () => h(UserOutlined), label: '账号资料' }],
    }
  }
  if (topKey.value === '/notifications') {
    return {
      title: '通知',
      items: [{ key: '/notifications', icon: () => h(BellOutlined), label: '全部通知' }],
    }
  }
  if (topKey.value === '/admin') {
    return {
      title: '系统管理',
      items: [
        { key: '/admin/users', icon: () => h(UserOutlined), label: '用户管理' },
        { key: '/admin/roles', icon: () => h(SafetyCertificateOutlined), label: '角色权限' },
        { key: '/admin/teams', icon: () => h(TeamOutlined), label: '团队管理' },
        { key: '/admin/categories', icon: () => h(ApartmentOutlined), label: '分类管理' },
        { key: '/admin/notifications', icon: () => h(BellOutlined), label: '发送通知' },
      ],
    }
  }
  return {
    title: '首页大盘',
    items: [{ key: '/dashboard', icon: () => h(HomeOutlined), label: '工作概览' }],
  }
})

function onMenuSelect(info: { key: string | number }) {
  void router.push(String(info.key))
}

function onUserMenuClick(info: { key: string | number }) {
  const key = String(info.key)
  if (key === 'profile') {
    void router.push('/profile')
  } else if (key === 'logout') {
    authApi.logout().catch(() => undefined)
    clearAuth()
    void router.push('/login')
  }
}
</script>

<template>
  <a-layout class="kh-root">
    <a-layout-header class="kh-header" :style="{ background: token.colorBgContainer }">
      <div class="kh-logo" @click="router.push('/dashboard')">
        <BrandLogo />
        <span class="kh-logo-text">Knowledge Hub</span>
      </div>
      <a-menu
        class="kh-top-menu"
        mode="horizontal"
        :selected-keys="[topKey === '/admin' ? '/admin/users' : topKey]"
        :items="topItems"
        @click="onMenuSelect"
      />
      <div class="kh-header-right">
        <a-badge :count="unread" size="small" class="kh-bell">
          <BellOutlined
            style="font-size: 18px; cursor: pointer"
            @click="router.push('/notifications')"
          />
        </a-badge>
        <a-dropdown>
          <div class="kh-user">
            <a-avatar :size="28" :src="user?.avatar || undefined">
              <template #icon>
                <UserOutlined />
              </template>
            </a-avatar>
            <span>{{ displayName(user) }}</span>
            <a-tag
              v-for="team in myTeams.slice(0, 2)"
              :key="team.id"
              style="margin-inline-end: 0"
            >
              {{ team.teamName }}
            </a-tag>
            <a-tooltip
              v-if="myTeams.length > 2"
              :title="myTeams.map((t) => t.teamName).join('、')"
            >
              <a-tag style="margin-inline-end: 0">+{{ myTeams.length - 2 }}</a-tag>
            </a-tooltip>
          </div>
          <template #overlay>
            <a-menu @click="onUserMenuClick">
              <template v-if="can(user, 'profile')">
                <a-menu-item key="profile">个人中心</a-menu-item>
                <a-menu-divider />
              </template>
              <a-menu-item key="logout">退出登录</a-menu-item>
            </a-menu>
          </template>
        </a-dropdown>
      </div>
    </a-layout-header>

    <a-layout>
      <a-layout-sider
        class="kh-sider"
        theme="light"
        :width="220"
        :collapsed-width="64"
        collapsible
        :collapsed="collapsed"
        :trigger="null"
      >
        <div v-if="!collapsed" class="kh-sider-title">{{ side.title }}</div>
        <a-menu
          mode="inline"
          :selected-keys="[route.path]"
          :items="side.items"
          @click="onMenuSelect"
        />
        <div class="kh-sider-bottom" @click="collapsed = !collapsed">
          <MenuUnfoldOutlined v-if="collapsed" />
          <MenuFoldOutlined v-else />
          <span v-if="!collapsed">收起菜单</span>
        </div>
      </a-layout-sider>
      <a-layout-content class="kh-content">
        <router-view />
      </a-layout-content>
    </a-layout>
  </a-layout>
</template>
