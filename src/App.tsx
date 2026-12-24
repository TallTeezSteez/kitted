import { useEffect } from 'react'
import { AuthScreen, NewPassword } from './features/auth/AuthScreen'
import { GasCalc } from './features/calc/GasCalc'
import { TripCalc } from './features/calc/TripCalc'
import { GearScreen, TOOLS } from './features/gear/GearScreen'
import { categoryMenu, listMenu, openCategoryDialog, openListDialog } from './features/gear/structureMenus'
import { PlanScreen } from './features/plan/PlanScreens'
import { SettingsScreen } from './features/settings/SettingsScreen'
import { openWelcome } from './features/settings/Welcome'
import type { Category, List } from './domain/types'
import { desktop, initTransparency, setGlassTheme } from './lib/desktop'
import { supabase } from './lib/supabase'
import { go, usePrefs, useRoute, type Route } from './state/prefs'
import { useRegistry } from './state/registry'
import { useStore } from './state/store'
import { syncNow } from './state/sync'
import { Icon } from './ui/Icon'
import { Logo } from './ui/Logo'
import { UpdateNote } from './ui/UpdateNote'
import { openSheet, OverlayHost, useContextMenu } from './ui/overlay'

// Kitted's saved theme names map onto the shared theme's looks: light is Latte. System follows the device.
const LOOK: Record<string, string> = { mocha: 'mocha', light: 'latte', dark: 'dark' }

function useTheme() {
  const theme = useStore((s) => s.settings.theme)
  useEffect(() => initTransparency(), [])
  useEffect(() => {
    const root = document.documentElement
    const mq = matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const active = theme === 'system' ? (mq.matches ? 'dark' : 'latte') : LOOK[theme] ?? 'mocha'
      root.dataset.theme = active
      // The status bar / title color follows the page color (read from the theme's --ground, so no hex lives here).
      const probe = document.createElement('i')
      probe.style.cssText = 'position:fixed;width:0;height:0;transition:none;background:var(--ground)'
      document.body.appendChild(probe)
      const bg = getComputedStyle(probe).backgroundColor
      probe.remove()
      if (bg) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg)
      setGlassTheme(active)
    }
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [theme])
}

export default function App() {
  const status = useStore((s) => s.status)
  const onboarded = useStore((s) => s.settings.onboarded)
  const frame = usePrefs((p) => p.frame)
  useTheme()

  useEffect(() => {
    if (!supabase) return
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') setTimeout(() => openSheet((close) => <NewPassword close={close} />), 0)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (status === 'ready' && !onboarded) openWelcome()
  }, [status, onboarded])

  let body
  if (status === 'booting' || status === 'loading') body = <Splash />
  else if (status === 'signedOut') body = <AuthScreen />
  else body = <Shell />

  return (
    <div className={`frame frame-${frame}`}>
      {body}
      {desktop() && <UpdateNote />}
      <OverlayHost />
    </div>
  )
}

function Splash() {
  return (
    <div className="splash">
      <Logo size={64} />
      <div className="wordmark">KITTED</div>
      <div className="muted small">Loading your gear…</div>
    </div>
  )
}

function Shell() {
  const route = useRoute()
  return (
    <div className="app">
      <Sidebar route={route} />
      <div className="main">
        <TopBar />
        <main className="content">
          {route.tab === 'gear' && <GearScreen listId={route.listId} />}
          {route.tab === 'calc' && (route.tool === 'gas' ? <GasCalc /> : <TripCalc />)}
          {route.tab === 'plan' && <PlanScreen tool={route.tool} />}
          {route.tab === 'settings' && <SettingsScreen />}
        </main>
        <BottomNav route={route} />
      </div>
    </div>
  )
}

function TopBar() {
  const tagline = useStore((s) => s.settings.tagline)
  const sync = useStore((s) => s.sync)
  const pending = useStore((s) => Object.keys(s.outbox).length)
  const email = useStore((s) => s.email)
  const syncLabel =
    sync.state === 'syncing' ? 'Syncing…' : sync.state === 'offline' ? `Offline · ${pending} pending` : sync.state === 'error' ? 'Sync error — tap to retry' : pending ? 'Changes pending' : 'All changes synced'
  return (
    <header className="topbar">
      <button className="brand" onClick={() => go({ tab: 'gear' })}>
        <Logo size={36} />
        <span>
          <span className="wordmark">KITTED</span>
          {tagline && <span className="tagline">{tagline}</span>}
        </span>
      </button>
      <div className="row gap-s">
        {supabase && (
          <button className={`iconbtn sync-btn ${sync.state}`} onClick={() => void syncNow()} aria-label={syncLabel} title={syncLabel}>
            <Icon name="sync" size={18} />
            {(pending > 0 || sync.state === 'error' || sync.state === 'offline') && <i className="dot" />}
          </button>
        )}
        <button className="iconbtn avatar" onClick={() => go({ tab: 'settings' })} aria-label="Account and settings" title={email ?? 'Settings'}>
          {email ? <span className="initial">{email[0].toUpperCase()}</span> : <Icon name="user" size={18} />}
        </button>
      </div>
    </header>
  )
}

const NAV: { tab: Route['tab']; label: string; icon: string; to: Route }[] = [
  { tab: 'gear', label: 'Gear', icon: 'backpack', to: { tab: 'gear' } },
  { tab: 'calc', label: 'Calc', icon: 'calc', to: { tab: 'calc', tool: 'trip' } },
  { tab: 'plan', label: 'Plan', icon: 'clipboard', to: { tab: 'plan', tool: 'menu' } },
  { tab: 'settings', label: 'Settings', icon: 'settings', to: { tab: 'settings' } },
]

function BottomNav({ route }: { route: Route }) {
  return (
    <nav className="bottomnav" aria-label="Main">
      {NAV.map((n) => (
        <button key={n.tab} className={route.tab === n.tab ? 'on' : ''} onClick={() => go(n.to)} aria-current={route.tab === n.tab ? 'page' : undefined} aria-label={n.label}>
          <Icon name={n.icon} size={20} />
          <span>{n.label}</span>
        </button>
      ))}
    </nav>
  )
}

function Sidebar({ route }: { route: Route }) {
  const reg = useRegistry()
  const tagline = useStore((s) => s.settings.tagline)
  const advanced = useStore((s) => s.settings.advanced)
  const lastListId = usePrefs((p) => p.lastListId)
  const activeList = route.tab === 'gear' ? route.listId ?? lastListId : null
  return (
    <aside className="sidebar">
      <button className="brand" onClick={() => go({ tab: 'gear' })}>
        <Logo size={40} />
        <span>
          <span className="wordmark">KITTED</span>
          {tagline && <span className="tagline">{tagline}</span>}
        </span>
      </button>
      <nav className="side-nav">
        {NAV.map((n) => (
          <button key={n.tab} className={`navbtn ${route.tab === n.tab ? 'on' : ''}`} onClick={() => go(n.to)}>
            <Icon name={n.icon} size={18} /> {n.label}
          </button>
        ))}
      </nav>
      {advanced && (
        <div className="side-tools">
          {TOOLS.map((t) => (
            <button key={t.label} className="navbtn" onClick={() => go(t.route)}><Icon name={t.icon} size={16} /> {t.label}</button>
          ))}
        </div>
      )}
      <div className="side-tree">
        {reg.tree.map((n) => (
          <div key={n.category.id} className="side-cat">
            <SideCategory c={n.category} />
            {n.lists.map((l) => <SideList key={l.id} l={l} active={l.id === activeList} />)}
          </div>
        ))}
        <div className="row gap-s side-add">
          <button className="btn link" onClick={() => openListDialog({})}><Icon name="plus" size={14} /> List</button>
          <button className="btn link" onClick={() => openCategoryDialog()}><Icon name="plus" size={14} /> Category</button>
        </div>
      </div>
    </aside>
  )
}

function SideCategory({ c }: { c: Category }) {
  const cm = useContextMenu(() => categoryMenu(c), c.name)
  return (
    <div className="side-cat-head" {...cm}>
      <Icon name={c.icon ?? 'folder'} size={14} /> {c.name}
    </div>
  )
}

function SideList({ l, active }: { l: List; active: boolean }) {
  const cm = useContextMenu(() => listMenu(l), l.name)
  return (
    <button className={`navbtn side-list ${active ? 'on' : ''}`} onClick={() => go({ tab: 'gear', listId: l.id })} {...cm}>
      {l.name}
    </button>
  )
}
