const ICONS: Record<string, { bg: string; label: string; fontSize: number }> = {
  pdf: { bg: '#E53935', label: 'PDF', fontSize: 7 },
  doc: { bg: '#1E88E5', label: 'W', fontSize: 11 },
  docx: { bg: '#1E88E5', label: 'W', fontSize: 11 },
  xls: { bg: '#43A047', label: 'X', fontSize: 11 },
  xlsx: { bg: '#43A047', label: 'X', fontSize: 11 },
  ppt: { bg: '#FB8C00', label: 'P', fontSize: 11 },
  pptx: { bg: '#FB8C00', label: 'P', fontSize: 11 },
  txt: { bg: '#78909C', label: 'T', fontSize: 11 },
  md: { bg: '#5C6BC0', label: 'MD', fontSize: 7 },
}

export const FALLBACK_ICON = { bg: '#90A4AE', label: 'DOC', fontSize: 7 }

/** 从文件名 / 标题截取后缀；没有或无法识别时按 md */
export function extFromName(name?: string | null) {
  if (!name) return 'md'
  const base = name.split(/[/\\]/).pop() || name
  const idx = base.lastIndexOf('.')
  if (idx <= 0 || idx === base.length - 1) return 'md'
  const ext = base.slice(idx + 1).toLowerCase()
  return ext in ICONS ? ext : 'md'
}

export function fileTypeLabel(name?: string | null) {
  const key = extFromName(name)
  if (key === 'doc') return 'DOCX'
  if (key === 'xls') return 'XLSX'
  if (key === 'ppt') return 'PPTX'
  return key.toUpperCase()
}

export function fileIconSpec(name?: string | null) {
  return ICONS[extFromName(name)] ?? FALLBACK_ICON
}
