import { computed, ref } from 'vue'
import type { AuthUser } from './types'

const ACCESS_KEY = 'kh_access_token'
const REFRESH_KEY = 'kh_refresh_token'
const USER_KEY = 'kh_user'

function loadUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem(USER_KEY)
    return raw ? (JSON.parse(raw) as AuthUser) : null
  } catch {
    return null
  }
}

const currentUser = ref<AuthUser | null>(loadUser())

export function getAccessToken() {
  return localStorage.getItem(ACCESS_KEY)
}

export function getRefreshToken() {
  return localStorage.getItem(REFRESH_KEY)
}

export function getUser() {
  return currentUser.value
}

export function setAuth(params: {
  accessToken: string
  refreshToken: string
  user: AuthUser
}) {
  localStorage.setItem(ACCESS_KEY, params.accessToken)
  localStorage.setItem(REFRESH_KEY, params.refreshToken)
  localStorage.setItem(USER_KEY, JSON.stringify(params.user))
  currentUser.value = params.user
}

export function updateUser(user: AuthUser) {
  localStorage.setItem(USER_KEY, JSON.stringify(user))
  currentUser.value = user
}

export function clearAuth() {
  localStorage.removeItem(ACCESS_KEY)
  localStorage.removeItem(REFRESH_KEY)
  localStorage.removeItem(USER_KEY)
  currentUser.value = null
}

export function useAuth() {
  return computed(() => currentUser.value)
}
