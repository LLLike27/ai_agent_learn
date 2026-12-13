<script lang="ts">
import { defineComponent, h } from 'vue'
import { unified } from 'unified'
import remarkParse from 'remark-parse'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import remarkRehype from 'remark-rehype'
import rehypeRaw from 'rehype-raw'
import rehypeSanitize from 'rehype-sanitize'
import rehypeKatex from 'rehype-katex'
import type { Root } from 'hast'
import 'katex/dist/katex.min.css'
import { renderHastRoot } from './hastRender'

const processor = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(remarkMath)
  .use(remarkRehype, { allowDangerousHtml: true })
  .use(rehypeRaw)
  .use(rehypeSanitize)
  .use(rehypeKatex, { strict: 'ignore' })

/** 文档正文：GFM + MinerU 的 HTML 表格 + $ / $$ 公式 */
export default defineComponent({
  name: 'DocumentMarkdown',
  props: {
    content: {
      type: String,
      required: true,
    },
  },
  setup(props) {
    return () => {
      const tree = processor.runSync(processor.parse(props.content || '')) as Root
      const vnodes = renderHastRoot(tree, {
        transformElement(el, attrs, children) {
          if (el.tagName === 'a') {
            return h(
              'a',
              { ...attrs, target: '_blank', rel: 'noreferrer' },
              children,
            )
          }
          if (el.tagName === 'img') {
            return h('img', {
              ...attrs,
              src: attrs.src ?? '',
              alt: attrs.alt ?? '',
            })
          }
          if (el.tagName === 'table') {
            return h('div', { class: 'kh-md-table-wrap' }, [
              h('table', attrs, children),
            ])
          }
          return undefined
        },
      })
      return h('div', { class: 'kh-md kh-doc' }, vnodes)
    }
  },
})
</script>
