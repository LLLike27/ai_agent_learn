<script lang="ts">
import { defineComponent, h, type PropType, type VNodeChild } from 'vue'
import { unified } from 'unified'
import remarkParse from 'remark-parse'
import remarkGfm from 'remark-gfm'
import remarkRehype from 'remark-rehype'
import type { Root } from 'hast'
import { renderHastRoot } from './hastRender'
import type { CiteItem } from './citeUtils'
import { focusCite } from './citeUtils'

const processor = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(remarkRehype)

const CITE_PARENTS = new Set([
  'p',
  'li',
  'strong',
  'em',
  'h1',
  'h2',
  'h3',
  'h4',
  'td',
  'th',
  'a',
])

const HEADING_MAP: Record<string, string> = {
  h1: 'h3',
  h2: 'h3',
  h3: 'h4',
  h4: 'h4',
}

function splitCiteNodes(
  text: string,
  byIndex: Map<number, CiteItem>,
  onCite: (index: number) => void,
): VNodeChild[] {
  const parts = text.split(/(\[\d+\])/)
  if (parts.length === 1) return [text]
  return parts.map((part) => {
    const match = part.match(/^\[(\d+)\]$/)
    if (!match) return part
    const index = Number(match[1])
    if (!byIndex.has(index)) return part
    return h(
      'button',
      {
        type: 'button',
        class: 'kh-cite-inline',
        title: '查看本条用到的资料块',
        onClick: () => onCite(index),
      },
      part,
    )
  })
}

function injectCitesInVNodes(
  children: VNodeChild[],
  byIndex: Map<number, CiteItem>,
  onCite: (index: number) => void,
): VNodeChild[] {
  const out: VNodeChild[] = []
  for (const child of children) {
    if (typeof child === 'string' || typeof child === 'number') {
      out.push(...splitCiteNodes(String(child), byIndex, onCite))
    } else {
      out.push(child)
    }
  }
  return out
}

/** 回答 Markdown + [n] 定位到本条消息的引用卡 */
export default defineComponent({
  name: 'AnswerMarkdown',
  props: {
    text: {
      type: String,
      required: true,
    },
    sources: {
      type: Array as PropType<CiteItem[]>,
      default: () => [],
    },
    scope: {
      type: String,
      required: true,
    },
  },
  emits: ['cite'],
  setup(props, { emit }) {
    const handleCite = (index: number) => {
      emit('cite', index)
      focusCite(props.scope, index)
    }

    return () => {
      const byIndex = new Map(
        (props.sources ?? [])
          .filter((s) => s.index != null)
          .map((s) => [s.index as number, s]),
      )
      const tree = processor.runSync(processor.parse(props.text || '')) as Root
      const vnodes = renderHastRoot(tree, {
        transformElement(el, attrs, children) {
          if (!CITE_PARENTS.has(el.tagName)) return undefined
          const tag = HEADING_MAP[el.tagName] || el.tagName
          const nextAttrs =
            el.tagName === 'a'
              ? { ...attrs, target: '_blank', rel: 'noreferrer' }
              : attrs
          return h(tag, nextAttrs, injectCitesInVNodes(children, byIndex, handleCite))
        },
      })
      return h('div', { class: 'kh-md' }, vnodes)
    }
  },
})
</script>
