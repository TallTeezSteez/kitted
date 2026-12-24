// Overlays: context menus (right-click / long-press), sheets, confirm/prompt dialogs, toasts.
// All built from the shared theme's parts: .scrim.sheet + .dialog (a bottom sheet on a phone), .menu, .toast.
// theme/dialog-keys.js (installed in main.tsx) gives dialogs the cursor, keeps Tab inside, and closes the top one on
// Escape when the cursor is elsewhere; the Escape handlers below close it when the cursor is inside.

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { create } from 'zustand'
import { Icon } from './Icon'

export type MenuItem =
  | { label: string; icon?: string; onSelect: () => void; danger?: boolean; disabled?: boolean; hint?: string }
  | { header: string }
  | 'sep'

interface MenuState {
  items: MenuItem[]
  title?: string
  x: number
  y: number
  touch: boolean
}

interface SheetState {
  id: number
  render: (close: () => void) => ReactNode
  onClose?: () => void
}

interface ToastState {
  id: number
  msg: string
  action?: { label: string; run: () => void }
}

const useOverlay = create<{ menu: MenuState | null; sheets: SheetState[]; toast: ToastState | null }>(() => ({
  menu: null,
  sheets: [],
  toast: null,
}))

let sid = 0

export function openMenu(at: { x: number; y: number; touch?: boolean }, items: MenuItem[], title?: string) {
  useOverlay.setState({ menu: { items, title, x: at.x, y: at.y, touch: !!at.touch } })
}
export const closeMenu = () => useOverlay.setState({ menu: null })

/** Opens a dialog. `render` returns the theme's `.dialog` (header, .bodypad, footer); add `wide` to it for a wide one. */
export function openSheet(render: SheetState['render'], opts: { onClose?: () => void } = {}): () => void {
  const id = ++sid
  const close = () => {
    const s = useOverlay.getState().sheets.find((x) => x.id === id)
    useOverlay.setState((st) => ({ sheets: st.sheets.filter((x) => x.id !== id) }))
    s?.onClose?.()
  }
  useOverlay.setState((st) => ({ sheets: [...st.sheets, { id, render, ...opts }] }))
  return close
}

let toastTimer: number | undefined
export function toast(msg: string, action?: ToastState['action']) {
  clearTimeout(toastTimer)
  useOverlay.setState({ toast: { id: ++sid, msg, action } })
  toastTimer = window.setTimeout(() => useOverlay.setState({ toast: null }), action ? 5000 : 2600)
}

export function confirmDialog(o: { title: string; body?: ReactNode; confirm?: string; danger?: boolean; typeToConfirm?: string; notice?: boolean }): Promise<boolean> {
  return new Promise((resolve) => {
    let done = false
    const finish = (v: boolean, close: () => void) => {
      done = true
      resolve(v)
      close()
    }
    openSheet(
      (close) => <ConfirmBody o={o} onYes={() => finish(true, close)} onNo={() => finish(false, close)} />,
      { onClose: () => !done && resolve(false) },
    )
  })
}

function ConfirmBody({ o, onYes, onNo }: { o: Parameters<typeof confirmDialog>[0]; onYes: () => void; onNo: () => void }) {
  const [typed, setTyped] = useState('')
  const ok = !o.typeToConfirm || typed.trim().toUpperCase() === o.typeToConfirm
  return (
    <div className="dialog narrow">
      <header>
        <h2 className="dlg-title">{o.title}</h2>
        <span className="grow" />
        <button type="button" className="iconbtn" onClick={onNo} aria-label="Close"><Icon name="x" size={18} /></button>
      </header>
      {(o.body || o.typeToConfirm) && (
        <div className="bodypad stack">
          {o.body && <div className="dialog-body">{o.body}</div>}
          {o.typeToConfirm && (
            <label className="formfield">
              <span>Type {o.typeToConfirm} to confirm</span>
              <input autoFocus value={typed} onChange={(e) => setTyped(e.target.value)} />
            </label>
          )}
        </div>
      )}
      <footer>
        <span className="grow" />
        {!o.notice && <button className="btn" onClick={onNo}>Cancel</button>}
        <button className={`btn ${o.danger ? 'danger' : 'primary'}`} disabled={!ok} onClick={onYes} autoFocus={!o.typeToConfirm}>
          {o.confirm ?? 'OK'}
        </button>
      </footer>
    </div>
  )
}

export function promptDialog(o: {
  title: string
  label?: string
  value?: string
  placeholder?: string
  confirm?: string
  hint?: string
  multiline?: boolean
  allowEmpty?: boolean
}): Promise<string | null> {
  return new Promise((resolve) => {
    let done = false
    openSheet(
      (close) => (
        <PromptBody
          o={o}
          onDone={(v) => {
            done = true
            resolve(v)
            close()
          }}
        />
      ),
      { onClose: () => !done && resolve(null) },
    )
  })
}

function PromptBody({ o, onDone }: { o: Parameters<typeof promptDialog>[0]; onDone: (v: string | null) => void }) {
  const [v, setV] = useState(o.value ?? '')
  const ok = o.allowEmpty || v.trim().length > 0
  const submit = () => ok && onDone(v.trim())
  return (
    <form className="dialog narrow" onSubmit={(e) => (e.preventDefault(), submit())}>
      <header>
        <h2 className="dlg-title">{o.title}</h2>
        <span className="grow" />
        <button type="button" className="iconbtn" onClick={() => onDone(null)} aria-label="Close"><Icon name="x" size={18} /></button>
      </header>
      <div className="bodypad stack">
        <label className="formfield">
          {o.label && <span>{o.label}</span>}
          {o.multiline ? (
            <textarea autoFocus rows={3} value={v} placeholder={o.placeholder} onChange={(e) => setV(e.target.value)} />
          ) : (
            <input autoFocus value={v} placeholder={o.placeholder} onChange={(e) => setV(e.target.value)} onFocus={(e) => e.target.select()} />
          )}
        </label>
        {o.hint && <p className="hint">{o.hint}</p>}
      </div>
      <footer>
        <span className="grow" />
        <button type="button" className="btn" onClick={() => onDone(null)}>Cancel</button>
        <button type="submit" className="btn primary" disabled={!ok}>{o.confirm ?? 'Save'}</button>
      </footer>
    </form>
  )
}

// ─── right-click / long-press ─────────────────────────────────
/** Spread onto any element to give it a context menu (right-click desktop, long-press touch). */
export function useContextMenu(getItems: () => MenuItem[], title?: string | (() => string)) {
  const timer = useRef<number | undefined>(undefined)
  const start = useRef<{ x: number; y: number } | null>(null)
  const fired = useRef(false)
  const resolveTitle = () => (typeof title === 'function' ? title() : title)
  return {
    onContextMenu: (e: React.MouseEvent) => {
      e.preventDefault()
      e.stopPropagation()
      if (fired.current) return
      openMenu({ x: e.clientX, y: e.clientY }, getItems(), resolveTitle())
    },
    onPointerDown: (e: React.PointerEvent) => {
      fired.current = false
      if (e.pointerType === 'mouse') return
      start.current = { x: e.clientX, y: e.clientY }
      clearTimeout(timer.current)
      timer.current = window.setTimeout(() => {
        fired.current = true
        navigator.vibrate?.(12)
        openMenu({ x: start.current!.x, y: start.current!.y, touch: true }, getItems(), resolveTitle())
      }, 480)
    },
    onPointerMove: (e: React.PointerEvent) => {
      if (!start.current) return
      if (Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > 10) {
        clearTimeout(timer.current)
        start.current = null
      }
    },
    onPointerUp: () => {
      clearTimeout(timer.current)
      start.current = null
    },
    onPointerCancel: () => {
      clearTimeout(timer.current)
      start.current = null
    },
    onClickCapture: (e: React.MouseEvent) => {
      if (fired.current) {
        e.preventDefault()
        e.stopPropagation()
        fired.current = false
      }
    },
  }
}

/** For a visible "⋯" button that opens the same menu. */
export function menuFromButton(e: React.MouseEvent, items: MenuItem[], title?: string) {
  e.stopPropagation()
  const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
  const touch = matchMedia('(pointer: coarse)').matches
  openMenu({ x: r.right, y: r.bottom + 4, touch }, items, title)
}

// ─── host ─────────────────────────────────────────────────────
export function OverlayHost() {
  const { menu, sheets, toast: t } = useOverlay()
  useEffect(() => {
    // navigating (incl. the phone's back button) dismisses whatever is open
    const onNav = () => {
      const open = useOverlay.getState().sheets
      useOverlay.setState({ menu: null, sheets: [] })
      open.forEach((s) => s.onClose?.())
    }
    window.addEventListener('hashchange', onNav)
    return () => window.removeEventListener('hashchange', onNav)
  }, [])
  return createPortal(
    <>
      {sheets.map((s, i) => (
        <Sheet key={s.id} s={s} top={i === sheets.length - 1} />
      ))}
      {menu && <Menu m={menu} />}
      {t && (
        <div className="toast" role="status" key={t.id}>
          <span>{t.msg}</span>
          {t.action && (
            <button
              className="btn link small"
              onClick={() => {
                t.action!.run()
                useOverlay.setState({ toast: null })
              }}
            >
              {t.action.label}
            </button>
          )}
        </div>
      )}
    </>,
    document.body,
  )
}

function Sheet({ s, top }: { s: SheetState; top: boolean }) {
  const close = () => {
    useOverlay.setState((st) => ({ sheets: st.sheets.filter((x) => x.id !== s.id) }))
    s.onClose?.()
  }
  useEffect(() => {
    if (!top) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !useOverlay.getState().menu && close()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  // The content renders the theme's .dialog itself (a bottom sheet on a phone, a dialog on a wide window).
  return (
    <div className="scrim sheet" role="dialog" aria-modal="true" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      {s.render(close)}
    </div>
  )
}

function Menu({ m }: { m: MenuState }) {
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState({ left: m.x, top: m.y })
  useLayoutEffect(() => {
    if (m.touch || !ref.current) return
    const r = ref.current.getBoundingClientRect()
    setPos({
      left: Math.max(8, Math.min(m.x, window.innerWidth - r.width - 8)),
      top: Math.max(8, Math.min(m.y, window.innerHeight - r.height - 8)),
    })
  }, [m])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeMenu()
    window.addEventListener('keydown', onKey)
    window.addEventListener('resize', closeMenu)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', closeMenu)
    }
  }, [])
  const list = (
    <div ref={ref} className="menu" style={m.touch ? undefined : pos} role="menu">
      {m.title && <div className="label">{m.title}</div>}
      {m.items.map((it, i) =>
        it === 'sep' ? (
          <hr key={i} />
        ) : 'header' in it ? (
          <div key={i} className="label">{it.header}</div>
        ) : (
          <button
            key={i}
            role="menuitem"
            className={it.danger ? 'danger' : ''}
            disabled={it.disabled}
            onClick={() => {
              closeMenu()
              it.onSelect()
            }}
          >
            {it.icon && <Icon name={it.icon} size={16} className="icon" />}
            <span>{it.label}</span>
            {it.hint && <span className="hint">{it.hint}</span>}
          </button>
        ),
      )}
    </div>
  )
  const dismiss = {
    onMouseDown: (e: React.MouseEvent) => e.target === e.currentTarget && closeMenu(),
    onContextMenu: (e: React.MouseEvent) => {
      e.preventDefault()
      closeMenu()
    },
  }
  // Touch: the menu sits in a bottom sheet (the theme turns a .menu inside a sheet into an action sheet).
  return m.touch ? (
    <div className="scrim sheet" {...dismiss}>
      <div className="dialog">{list}</div>
    </div>
  ) : (
    <div className="menu-backdrop" {...dismiss}>{list}</div>
  )
}
