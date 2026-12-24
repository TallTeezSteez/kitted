export function fmtWeight(oz: number | null | undefined): string {
  if (!oz) return ''
  const lb = Math.floor(oz / 16)
  const rem = Math.round((oz - lb * 16) * 10) / 10
  if (!lb) return `${rem} oz`
  return rem ? `${lb} lb ${rem} oz` : `${lb} lb`
}

export const fmtLb = (oz: number) => `${(oz / 16).toFixed(1)} lb`

export const money = (n: number | null | undefined, digits = 2) =>
  n == null ? '' : `$${n.toLocaleString(undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits })}`

export const moneyShort = (n: number | null | undefined) =>
  n == null ? '' : Number.isInteger(n) ? `$${n}` : money(n)

export function parseNum(v: string): number | null {
  const n = parseFloat(v.replace(/[$,]/g, ''))
  return Number.isFinite(n) ? n : null
}

export function safeUrl(v: string | null | undefined): string | null {
  if (!v) return null
  const s = v.trim()
  const withProto = /^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s}`
  try {
    const u = new URL(withProto)
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : null
  } catch {
    return null
  }
}

/** Resize an image file to a compact JPEG data URL for offline storage. */
export async function compressImage(file: File, max = 800): Promise<string> {
  const bmp = await createImageBitmap(file)
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas')
  c.width = Math.round(bmp.width * scale)
  c.height = Math.round(bmp.height * scale)
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
  return c.toDataURL('image/jpeg', 0.72)
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
