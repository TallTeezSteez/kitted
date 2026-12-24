import { useEffect, useState, useSyncExternalStore } from 'react'

// The Windows desktop app (desktop/) adds window.kittedDesktop. It doesn't exist on the web or phone.
export type UpdateStatus =
  | { state: 'checking' }
  | { state: 'none' }
  | { state: 'available'; version?: string }
  | { state: 'downloading'; percent: number }
  | { state: 'ready'; version?: string }
  | { state: 'error'; message: string }
  | { state: 'dev' }

export interface KittedDesktop {
  version: string
  getAutoUpdate(): Promise<boolean>
  setAutoUpdate(on: boolean): Promise<void>
  checkForUpdates(): Promise<void>
  restartToUpdate(): Promise<void>
  getUpdateStatus(): Promise<UpdateStatus>
  onUpdateStatus(cb: (s: UpdateStatus) => void): () => void
  retry(): Promise<void>
  // Added later than the first desktop builds, so an older installed app may not have them.
  getTransparency?(): Promise<number>
  setTransparency?(percent: number): Promise<void>
  setGlassTheme?(theme: string): Promise<void>
}

declare global {
  interface Window {
    kittedDesktop?: KittedDesktop
  }
}

export const desktop = (): KittedDesktop | null => (typeof window !== 'undefined' && window.kittedDesktop) || null

/** Latest update status from the desktop app, kept current while mounted. */
export function useUpdateStatus(): UpdateStatus | null {
  const [status, setStatus] = useState<UpdateStatus | null>(null)
  useEffect(() => {
    const d = desktop()
    if (!d) return
    let live = true
    void d.getUpdateStatus().then((s) => live && setStatus((cur) => cur ?? s)).catch(() => {})
    const off = d.onUpdateStatus((s) => live && setStatus(s))
    return () => { live = false; off() }
  }, [])
  return status
}

// ── Window transparency (Mocha only, desktop app only; same idea as Updraft's applyGlass) ──
export const TRANSPARENCY_MAX = 40

let glass = { theme: 'mocha', percent: 0 }
const glassListeners = new Set<() => void>()

/** Puts data-glass and --t on the page. Web and phone never get 'on'. */
function applyGlass() {
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-transparency: reduce)').matches
  const on = !!desktop() && glass.theme === 'mocha' && glass.percent > 0 && !reduced
  document.documentElement.dataset.glass = on ? 'on' : 'off'
  document.documentElement.style.setProperty('--t', `${on ? glass.percent : 0}%`)
  glassListeners.forEach((l) => l())
}

/** The active theme changed: re-apply and tell the window (it swaps acrylic and its background color). */
export function setGlassTheme(theme: string) {
  glass = { ...glass, theme }
  applyGlass()
  void desktop()?.setGlassTheme?.(theme)?.catch(() => {})
}

/** Live while the slider drags (nothing saved). */
export function previewTransparency(percent: number) {
  glass = { ...glass, percent: Math.max(0, Math.min(TRANSPARENCY_MAX, Math.round(percent))) }
  applyGlass()
}

/** Slider let go, or Reset: save on this device. */
export function saveTransparency(percent: number) {
  previewTransparency(percent)
  void desktop()?.setTransparency?.(glass.percent)?.catch(() => {})
}

/** Reads the saved value once at startup. Returns a cleanup for useEffect. */
export function initTransparency() {
  const d = desktop()
  if (!d) return
  void d.getTransparency?.()?.then((p) => typeof p === 'number' && previewTransparency(p)).catch(() => {})
}

export function useTransparency(): number {
  return useSyncExternalStore(
    (cb) => { glassListeners.add(cb); return () => { glassListeners.delete(cb) } },
    () => glass.percent,
  )
}
