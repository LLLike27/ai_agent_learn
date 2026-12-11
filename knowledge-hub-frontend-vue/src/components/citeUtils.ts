export interface CiteItem {
  index?: number
  documentId: string
  documentTitle: string
  heading?: string | null
  excerpt?: string
}

export function citeAnchorId(scope: string, index: number) {
  return `kh-cite-${scope}-${index}`
}

export function focusCite(scope: string, index: number) {
  const el = document.getElementById(citeAnchorId(scope, index))
  if (!el) return
  el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' })
  el.classList.remove('flash')
  void el.offsetWidth
  el.classList.add('flash')
}
