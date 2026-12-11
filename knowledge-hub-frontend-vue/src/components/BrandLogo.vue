<script setup lang="ts">
withDefaults(
  defineProps<{
    size?: number
  }>(),
  { size: 28 },
)
</script>

<template>
  <!-- Knowledge Hub 品牌标：中心节点向外辐射，表示知识汇聚 -->
  <svg
    :width="size"
    :height="size"
    viewBox="0 0 32 32"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    style="display: block; flex-shrink: 0"
  >
    <rect width="32" height="32" rx="8" fill="#1677ff" />
    <path
      d="M16 12.6V8.6M19.1 17.8l3.9 2.2M12.9 17.8L9 20"
      stroke="#fff"
      stroke-width="1.7"
      stroke-linecap="round"
    />
    <circle cx="16" cy="16" r="3.4" fill="#fff" />
    <circle cx="16" cy="7.2" r="2" fill="#69b1ff" />
    <circle cx="24.8" cy="21.2" r="2" fill="#69b1ff" />
    <circle cx="7.2" cy="21.2" r="2" fill="#69b1ff" />
    <circle cx="16" cy="7.2" r="1.15" fill="#fff" />
    <circle cx="24.8" cy="21.2" r="1.15" fill="#fff" />
    <circle cx="7.2" cy="21.2" r="1.15" fill="#fff" />
  </svg>
</template>
