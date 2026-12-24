// Per-device UI preferences (not synced): last open list, collapsed sections,
// toolbar open state, active filter, responsive preview frame.

import { useEffect, useState } from 'react'
import { create } from 'zustand'
import { local } from '../lib/kv'

export type Filter = 'all' | 'todo' | 'packed' | 'trip' | 'buy' | 'notes'
export type Frame = 'desktop' | 'tablet' | 'mobile'

interface Prefs {
  lastListId: string | null
  collapsed: Record<string, true>
  toolbarOpen: boolean
  filter: Filter
  /** tag id the gear list is narrowed to (absent in prefs saved before tags existed) */
  tagFilter?: string | null
  frame: Frame
}

const KEY = 'kitted:prefs'
export const usePrefs = create<Prefs>(() =>
  local.get<Prefs>(KEY, { lastListId: null, collapsed: {}, toolbarOpen: true, filter: 'all', tagFilter: null, frame: 'desktop' }),
)
usePrefs.subscribe((s) => local.set(KEY, s))

export const setPrefs = (p: Partial<Prefs>) => usePrefs.setState(p)
export const toggleCollapsed = (id: string) =>
  usePrefs.setState((s) => {
    const c = { ...s.collapsed }
    if (c[id]) delete c[id]
    else c[id] = true
    return { collapsed: c }
  })

// ─── hash routing ─────────────────────────────────────────────
export type Route =
  | { tab: 'gear'; listId?: string }
  | { tab: 'calc'; tool: 'trip' | 'gas' }
  | { tab: 'plan'; tool: 'menu' | 'packing' | 'shopping' | 'history' }
  | { tab: 'settings' }

export function parseRoute(hash: string): Route {
  const [, tab, arg] = hash.replace(/^#/, '').split('/')
  if (tab === 'calc') return { tab, tool: arg === 'gas' ? 'gas' : 'trip' }
  if (tab === 'plan') return { tab, tool: (['menu', 'packing', 'shopping', 'history'] as const).find((t) => t === arg) ?? 'menu' }
  if (tab === 'settings') return { tab }
  return { tab: 'gear', listId: arg || undefined }
}

export function href(r: Route): string {
  if (r.tab === 'gear') return r.listId ? `#/gear/${r.listId}` : '#/gear'
  if (r.tab === 'settings') return '#/settings'
  return `#/${r.tab}/${r.tool}`
}

export const go = (r: Route) => {
  window.location.hash = href(r)
}

export function useRoute(): Route {
  const [hash, setHash] = useState(window.location.hash)
  useEffect(() => {
    const on = () => {
      setHash(window.location.hash)
      window.scrollTo({ top: 0 })
    }
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return parseRoute(hash)
}
