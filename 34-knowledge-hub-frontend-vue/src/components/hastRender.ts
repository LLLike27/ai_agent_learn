import type { Element, Properties, Root, RootContent } from 'hast'
import { h, type VNodeChild } from 'vue'

const VOID_TAGS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
])

const ATTR_ALIASES: Record<string, string> = {
  className: 'class',
  htmlFor: 'for',
  strokeWidth: 'stroke-width',
  strokeLinecap: 'stroke-linecap',
  strokeLinejoin: 'stroke-linejoin',
  strokeDasharray: 'stroke-dasharray',
  fillRule: 'fill-rule',
  clipRule: 'clip-rule',
}

function normalizeAttrKey(key: string) {
  if (key in ATTR_ALIASES) return ATTR_ALIASES[key]
  if (key.startsWith('aria') && key.length > 4) {
    return `aria-${key.slice(4).toLowerCase()}`
  }
  return key
}

export function hastPropsToAttrs(properties?: Properties): Record<string, unknown> {
  if (!properties) return {}
  const attrs: Record<string, unknown> = {}
  for (const [rawKey, val] of Object.entries(properties)) {
    if (val === undefined || val === null || val === false) continue
    const key = normalizeAttrKey(rawKey)
    if (val === true) {
      attrs[key] = ''
    } else if (Array.isArray(val)) {
      attrs[key] = val.join(' ')
    } else {
      attrs[key] = val
    }
  }
  return attrs
}

export type HastRenderOptions = {
  transformElement?: (
    el: Element,
    attrs: Record<string, unknown>,
    children: VNodeChild[],
  ) => VNodeChild | undefined
  transformText?: (value: string, inCodeOrPre: boolean) => VNodeChild
}

export function renderHastRoot(root: Root, options: HastRenderOptions = {}): VNodeChild[] {
  return renderChildren(root.children, options, false)
}

function renderChildren(
  nodes: RootContent[],
  options: HastRenderOptions,
  inCodeOrPre: boolean,
): VNodeChild[] {
  const out: VNodeChild[] = []
  for (const node of nodes) {
    if (node.type === 'text') {
      out.push(
        options.transformText ? options.transformText(node.value, inCodeOrPre) : node.value,
      )
      continue
    }
    if (node.type === 'element') {
      const nextCode = inCodeOrPre || node.tagName === 'code' || node.tagName === 'pre'
      const attrs = hastPropsToAttrs(node.properties)
      const children = VOID_TAGS.has(node.tagName)
        ? []
        : renderChildren(node.children, options, nextCode)
      if (options.transformElement) {
        const custom = options.transformElement(node, attrs, children)
        if (custom !== undefined) {
          out.push(custom)
          continue
        }
      }
      out.push(h(node.tagName, attrs, VOID_TAGS.has(node.tagName) ? undefined : children))
    }
  }
  return out
}
