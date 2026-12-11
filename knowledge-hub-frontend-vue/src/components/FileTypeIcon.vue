<script setup lang="ts">
import { computed } from 'vue'
import { fileIconSpec } from './fileType'

const props = withDefaults(
  defineProps<{
    name?: string | null
    size?: number
  }>(),
  { name: undefined, size: 22 },
)

const spec = computed(() => fileIconSpec(props.name))
</script>

<template>
  <!-- 按文件名后缀画圆角色块图标（PDF / W / X / P） -->
  <svg
    :width="size"
    :height="size"
    viewBox="0 0 22 22"
    aria-hidden="true"
    style="flex-shrink: 0; display: block"
  >
    <rect width="22" height="22" rx="4" :fill="spec.bg" />
    <text
      x="11"
      y="15"
      text-anchor="middle"
      fill="#fff"
      :font-size="spec.fontSize"
      font-weight="700"
      font-family="system-ui, -apple-system, sans-serif"
    >
      {{ spec.label }}
    </text>
  </svg>
</template>
