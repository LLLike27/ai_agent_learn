<script setup lang="ts">
import FileTypeIcon from './FileTypeIcon.vue'
import { citeAnchorId, type CiteItem } from './citeUtils'

defineProps<{
  items: CiteItem[]
  scope: string
  activeIndex?: number | null
}>()

const emit = defineEmits<{
  select: [index: number]
}>()
</script>

<template>
  <div v-if="items.length" class="kh-cite-list">
    <div class="kh-cite-list-title">引用文档 ({{ items.length }})</div>
    <div class="kh-cite-rail">
      <div
        v-for="(s, i) in items"
        :key="`${s.documentId}-${s.index ?? i + 1}`"
        :id="citeAnchorId(scope, s.index ?? i + 1)"
        :class="['kh-cite', { active: activeIndex === (s.index ?? i + 1) }]"
        @click="emit('select', s.index ?? i + 1)"
      >
        <FileTypeIcon :name="s.documentTitle" :size="28" />
        <div class="kh-cite-body">
          <div class="kh-cite-title" :title="s.documentTitle">
            [{{ s.index ?? i + 1 }}] {{ s.documentTitle }}
          </div>
          <div v-if="s.heading" class="kh-cite-heading" :title="s.heading">
            {{ s.heading }}
          </div>
          <div v-if="s.excerpt" class="kh-cite-meta" :title="s.excerpt">
            {{ s.excerpt }}
          </div>
          <router-link
            class="kh-cite-open"
            :to="`/documents/${s.documentId}`"
            target="_blank"
            rel="noreferrer"
            @click.stop
          >
            查看原文
          </router-link>
        </div>
      </div>
    </div>
  </div>
</template>
