import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import { getUser } from '../auth'
import { can, isAdmin, isReviewer } from '../utils'
import AppLayout from '../layouts/AppLayout.vue'

declare module 'vue-router' {
  interface RouteMeta {
    public?: boolean
    guestOnly?: boolean
    perm?: string
    role?: 'admin' | 'reviewer'
  }
}

const routes: RouteRecordRaw[] = [
  {
    path: '/login',
    name: 'login',
    component: () => import('../pages/LoginPage.vue'),
    meta: { public: true, guestOnly: true },
  },
  {
    path: '/share/:code',
    name: 'share',
    component: () => import('../pages/SharePage.vue'),
    meta: { public: true },
  },
  {
    path: '/',
    component: AppLayout,
    children: [
      { path: '', redirect: '/dashboard' },
      {
        path: 'dashboard',
        name: 'dashboard',
        component: () => import('../pages/DashboardPage.vue'),
      },
      {
        path: 'documents',
        name: 'documents',
        component: () => import('../pages/DocumentsPage.vue'),
        props: { mine: false },
        meta: { perm: 'document:list' },
      },
      {
        path: 'documents/mine',
        name: 'documents-mine',
        component: () => import('../pages/DocumentsPage.vue'),
        props: { mine: true },
        meta: { perm: 'document:list' },
      },
      {
        path: 'favorites',
        name: 'favorites',
        component: () => import('../pages/FavoritesPage.vue'),
        meta: { perm: 'document:list' },
      },
      {
        path: 'documents/new',
        name: 'document-new',
        component: () => import('../pages/DocumentEditPage.vue'),
        meta: { perm: 'document:create' },
      },
      {
        path: 'documents/:id/versions',
        name: 'document-versions',
        component: () => import('../pages/DocumentVersionsPage.vue'),
        meta: { perm: 'document:list' },
      },
      {
        path: 'documents/:id/edit',
        name: 'document-edit',
        component: () => import('../pages/DocumentEditPage.vue'),
        meta: { perm: 'document:edit' },
      },
      {
        path: 'documents/:id',
        name: 'document-detail',
        component: () => import('../pages/DocumentDetailPage.vue'),
        meta: { perm: 'document:list' },
      },
      {
        path: 'search',
        name: 'search',
        component: () => import('../pages/SearchPage.vue'),
        meta: { perm: 'search' },
      },
      {
        path: 'chat',
        name: 'chat',
        component: () => import('../pages/ChatPage.vue'),
        meta: { perm: 'search' },
      },
      {
        path: 'graph',
        name: 'graph',
        component: () => import('../pages/GraphPage.vue'),
        meta: { perm: 'search' },
      },
      {
        path: 'notifications',
        name: 'notifications',
        component: () => import('../pages/NotificationsPage.vue'),
      },
      {
        path: 'profile',
        name: 'profile',
        component: () => import('../pages/ProfilePage.vue'),
        meta: { perm: 'profile' },
      },
      {
        path: 'admin/users',
        name: 'admin-users',
        component: () => import('../pages/admin/UsersPage.vue'),
        meta: { role: 'admin' },
      },
      {
        path: 'admin/roles',
        name: 'admin-roles',
        component: () => import('../pages/admin/RolesPage.vue'),
        meta: { role: 'admin' },
      },
      {
        path: 'admin/teams',
        name: 'admin-teams',
        component: () => import('../pages/admin/TeamsPage.vue'),
        meta: { role: 'admin' },
      },
      {
        path: 'admin/notifications',
        name: 'admin-notifications',
        component: () => import('../pages/admin/BroadcastPage.vue'),
        meta: { role: 'admin' },
      },
      {
        path: 'admin/categories',
        name: 'admin-categories',
        component: () => import('../pages/admin/CategoriesPage.vue'),
        meta: { role: 'admin' },
      },
      {
        path: 'admin/reviews',
        name: 'admin-reviews',
        component: () => import('../pages/admin/ReviewsPage.vue'),
        meta: { role: 'reviewer' },
      },
    ],
  },
  {
    path: '/:pathMatch(.*)*',
    redirect: () => (getUser() ? '/dashboard' : '/login'),
  },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
})

router.beforeEach((to) => {
  const user = getUser()
  if (to.meta.guestOnly && user) {
    return '/dashboard'
  }
  if (!to.meta.public && !user) {
    return '/login'
  }
  if (to.meta.perm && !can(user, to.meta.perm)) {
    return '/dashboard'
  }
  if (to.meta.role === 'admin' && !isAdmin(user)) {
    return '/dashboard'
  }
  if (to.meta.role === 'reviewer' && !isReviewer(user)) {
    return '/dashboard'
  }
  return true
})

export default router
