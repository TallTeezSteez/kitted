import { useEffect, useId, useState } from 'react'
import { desktop, previewTransparency, saveTransparency, TRANSPARENCY_MAX, useTransparency, useUpdateStatus } from '../../lib/desktop'
import { checkOwmKey } from '../../lib/remote'
import { isLocalMode } from '../../lib/cloud'
import {
  deleteAccount, deleteAllLists, exportData, resetToDefaults, restore,
} from '../../state/actions'
import { setPrefs, usePrefs, type Frame } from '../../state/prefs'
import { listLabel, useRegistry } from '../../state/registry'
import { patchSettings, useStore } from '../../state/store'
import { signOut, syncNow } from '../../state/sync'
import { Icon } from '../../ui/Icon'
import { Toggle } from '../../ui/Toggle'
import { confirmDialog, toast } from '../../ui/overlay'
import { openNewPassword } from '../auth/AuthScreen'
import { openDefaultsPreview } from './DefaultsPreview'
import { People } from './People'
import { openRules } from './Rules'
import { openWelcome } from './Welcome'

type Pane = 'look' | 'general' | 'pricing' | 'desktop' | 'lists' | 'account' | 'people' | 'danger'

const THEMES: { value: 'mocha' | 'light' | 'dark' | 'system'; label: string }[] = [
  { value: 'mocha', label: 'Catppuccin Mocha' },
  { value: 'light', label: 'Catppuccin Latte (light)' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System (Latte or Dark)' },
]

/** Settings uses the shared theme's settings layout (sections on the left, rows on the right; a strip on a phone),
 *  as a page instead of a popup so the bottom nav keeps working. */
export function SettingsScreen() {
  const s = useStore((st) => st.settings)
  const isOwner = useStore((st) => st.isOwner)
  const [pane, setPane] = useState<Pane>('look')
  const panes: { id: Pane; label: string; icon: string }[] = [
    { id: 'look', label: 'Look', icon: 'sun' },
    { id: 'general', label: 'General', icon: 'bell' },
    { id: 'pricing', label: 'Pricing & Weather', icon: 'cloud' },
    ...(desktop() ? [{ id: 'desktop' as const, label: 'Desktop app', icon: 'monitor' }] : []),
    { id: 'lists', label: 'Lists', icon: 'list' },
    { id: 'account', label: 'Account', icon: 'user' },
    ...(isOwner ? [{ id: 'people' as const, label: 'People', icon: 'users' }] : []),
    { id: 'danger', label: 'Danger zone', icon: 'alert' },
  ]
  const title = panes.find((p) => p.id === pane)?.label

  return (
    <div className="screen">
      <h1 className="display lg">Settings</h1>
      <div className="settings settings-page">
        <div className="cols">
          <nav aria-label="Settings sections">
            {panes.map((p) => (
              <button key={p.id} className={`navbtn ${pane === p.id ? 'on' : ''}`} onClick={() => setPane(p.id)} aria-current={pane === p.id ? 'page' : undefined}>
                <Icon name={p.icon} size={16} className="icon" /> {p.label}
              </button>
            ))}
          </nav>
          <div className="setpane">
            <h3>{title}</h3>
            {pane === 'look' && (
              <>
                <div className="field">
                  <label htmlFor="set-theme">Theme<div className="hint">The same looks as all your apps.</div></label>
                  <select id="set-theme" value={s.theme} onChange={(e) => patchSettings({ theme: e.target.value as typeof s.theme })}>
                    {THEMES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                  </select>
                </div>
                <PreviewAs />
              </>
            )}
            {pane === 'general' && (
              <>
                <SetToggle
                  label="Advanced mode"
                  hint="Simple hides the calculator bar, search, and filters — keeps your gear list and its tabs."
                  checked={s.advanced}
                  onChange={(v) => patchSettings({ advanced: v })}
                />
                <SetToggle label="Show weights" hint="Item and pack weights in lb/oz." checked={s.show_weights} onChange={(v) => patchSettings({ show_weights: v })} />
                <SetToggle label="Notifications" hint="Coming with the native app — not available here yet." checked={false} disabled onChange={() => {}} />
              </>
            )}
            {pane === 'pricing' && (
              <>
                <ZipField />
                <WeatherKey />
              </>
            )}
            {pane === 'desktop' && (
              <>
                <DesktopUpdates />
                <WindowTransparency mocha={s.theme === 'mocha'} />
              </>
            )}
            {pane === 'lists' && (
              <>
                <TaglineField />
                <div className="field">
                  <label>Tools</label>
                  <div className="cluster">
                    <button className="btn soft" onClick={openRules}><Icon name="bell" size={18} /> Manage Rules</button>
                    <button className="btn soft" onClick={() => void exportData()}><Icon name="download" size={18} /> Download my data</button>
                    <button className="btn ghost" onClick={openWelcome}><Icon name="info" size={18} /> Replay welcome</button>
                  </div>
                </div>
                <DeletedBuiltins />
                <AdminOnly />
              </>
            )}
            {pane === 'account' && <Account />}
            {pane === 'people' && <People />}
            {pane === 'danger' && <DangerZone />}
          </div>
        </div>
      </div>
      <p className="version mono">KITTED v1.0 · {isLocalMode ? 'LOCAL MODE' : 'CLOUD SYNC'}</p>
      <p className="theme-credit">Theme: Catppuccin (MIT)</p>
    </div>
  )
}

function DangerZone() {
  return (
    <>
      <DangerRow
        title="Reset to default lists"
        body="Clears every customization and restores the starter lists. Trips, shopping list and settings stay."
        label="Reset lists"
        run={async () => {
          if (await confirmDialog({ title: 'Reset to default lists?', body: 'All your list edits, custom items, sections and categories are replaced by the starter set.', confirm: 'Reset lists', danger: true })) {
            resetToDefaults()
            toast('Lists reset to defaults')
          }
        }}
      />
      <DangerRow
        title="Delete all lists"
        body="A blank slate: every category, list, section and item is removed."
        label="Delete all lists"
        run={async () => {
          if (await confirmDialog({ title: 'Delete all lists?', body: 'Every category, list and item is deleted. You can bring the starter lists back with “Reset to default lists”.', confirm: 'Delete all', danger: true, typeToConfirm: 'DELETE' })) {
            deleteAllLists()
            toast('All lists deleted')
          }
        }}
      />
      <DangerRow
        title="Delete account"
        body="Permanently deletes your account and everything in it. This can’t be undone."
        label="Delete account"
        run={async () => {
          if (await confirmDialog({ title: 'Delete your account?', body: 'Your login, lists, trips, shopping list and settings are erased from the cloud for good.', confirm: 'Delete forever', danger: true, typeToConfirm: 'DELETE' })) {
            try {
              await deleteAccount()
            } catch (e) {
              toast(`Couldn’t delete: ${(e as Error).message}`)
            }
          }
        }}
      />
    </>
  )
}

/** A settings row with an on / off switch. Clicking the name flips it too. */
function SetToggle({ label, hint, checked, onChange, disabled }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  const id = useId()
  return (
    <div className={`field ${disabled ? 'disabled' : ''}`}>
      <label htmlFor={id}>{label}{hint && <div className="hint">{hint}</div>}</label>
      <Toggle id={id} checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
    </div>
  )
}

function DesktopUpdates() {
  const d = desktop()
  const status = useUpdateStatus()
  const [auto, setAuto] = useState(true)
  useEffect(() => {
    void d?.getAutoUpdate().then(setAuto).catch(() => {})
  }, [d])
  if (!d) return null
  const busy = status?.state === 'checking' || status?.state === 'downloading'
  const text =
    status?.state === 'checking' ? 'Checking…'
    : status?.state === 'none' ? "You're up to date"
    : status?.state === 'available' ? 'Update found…'
    : status?.state === 'downloading' ? `Downloading update… ${status.percent}%`
    : status?.state === 'ready' ? 'Update ready — restart to install'
    : status?.state === 'error' ? status.message
    : status?.state === 'dev' ? 'Updates only work in the installed app.'
    : ''
  return (
    <>
      <div className="field">
        <label>
          Version {d.version}
          {text && <div className={`hint ${status?.state === 'error' ? 'error' : ''}`} role="status">{text}</div>}
        </label>
        {status?.state === 'ready' ? (
          <button className="btn primary small" onClick={() => void d.restartToUpdate()}>Restart now</button>
        ) : (
          <button className="btn soft small" disabled={busy} onClick={() => void d.checkForUpdates()}>Check for updates</button>
        )}
      </div>
      <SetToggle
        label="Update automatically"
        hint="Checks when Kitted opens and every 7 days, downloads in the background, and installs the next time you close the app."
        checked={auto}
        onChange={(v) => { setAuto(v); void d.setAutoUpdate(v) }}
      />
    </>
  )
}

function WindowTransparency({ mocha }: { mocha: boolean }) {
  const d = desktop()
  const percent = useTransparency()
  if (!d?.setTransparency) return null // an older installed app: update it first
  return (
    <div className={`field ${mocha ? '' : 'disabled'}`}>
      <label>
        Window transparency
        <div className="hint">
          {mocha
            ? 'Lets your desktop show through the window, blurred. Words stay easy to read.'
            : 'Only works with the Mocha theme. Pick Mocha in Look to use it.'}
        </div>
      </label>
      <div className="slider-row">
        <input
          type="range" min={0} max={TRANSPARENCY_MAX} step={1} value={percent} disabled={!mocha}
          aria-label="Window transparency"
          onChange={(e) => previewTransparency(Number(e.target.value))}
          onPointerUp={(e) => saveTransparency(Number((e.target as HTMLInputElement).value))}
          onKeyUp={(e) => saveTransparency(Number((e.target as HTMLInputElement).value))}
        />
        <output className="mono">{percent}%</output>
        <button className="btn soft small" disabled={!mocha || percent === 0} onClick={() => saveTransparency(0)}>Reset</button>
      </div>
    </div>
  )
}

function PreviewAs() {
  const frame = usePrefs((p) => p.frame)
  const opts: [Frame, string, string][] = [['desktop', 'Desktop', 'monitor'], ['tablet', 'Tablet', 'tablet'], ['mobile', 'Mobile', 'phone']]
  return (
    <div className="field">
      <label>Preview as<div className="hint">Shrinks the app to check other screen sizes. Only on this device.</div></label>
      <div className="segmented">
        {opts.map(([k, label, icon]) => (
          <button key={k} className={frame === k ? 'on' : ''} onClick={() => setPrefs({ frame: k })}><Icon name={icon} size={16} /> {label}</button>
        ))}
      </div>
    </div>
  )
}

function ZipField() {
  const zip = useStore((s) => s.settings.zip)
  const [v, setV] = useState(zip ?? '')
  const save = () => {
    const z = v.trim()
    if (z && !/^\d{5}$/.test(z)) return toast('Enter a 5-digit US zip code')
    patchSettings({ zip: z || null })
    toast(z ? 'Zip saved' : 'Zip cleared')
  }
  return (
    <div className="field">
      <label htmlFor="set-zip">Zip code (optional)<div className="hint">Used for local gas and grocery prices and your forecast. Blank = national estimate. Never shared.</div></label>
      <div className="inline-add">
        <input id="set-zip" inputMode="numeric" maxLength={5} value={v} placeholder="Your zip" onChange={(e) => setV(e.target.value.replace(/\D/g, ''))} />
        <button className="btn soft" disabled={v === (zip ?? '')} onClick={save}>Save</button>
      </div>
    </div>
  )
}

function WeatherKey() {
  const key = useStore((s) => s.settings.owm_key)
  const [v, setV] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <>
    <div className="field">
      <label>
        Weather forecasts
        <div className={`status ${key ? 'ok' : ''}`}>
          <i /> {key ? 'Connected to OpenWeatherMap' : 'Not connected — forecasts use a search-based estimate instead of real data'}
        </div>
      </label>
      {key && <button className="btn danger" onClick={() => patchSettings({ owm_key: null })}>Remove key</button>}
      {!key && (
          <div className="inline-add">
            <input type="password" autoComplete="off" value={v} placeholder="OpenWeatherMap API key" onChange={(e) => setV(e.target.value.trim())} />
            <button
              className="btn primary"
              disabled={!v || busy}
              onClick={async () => {
                setBusy(true)
                const ok = await checkOwmKey(v).catch(() => false)
                setBusy(false)
                if (!ok && !(await confirmDialog({ title: 'Key didn’t work yet', body: 'OpenWeatherMap rejected it. New keys can take up to 2 hours to activate. Save it anyway?', confirm: 'Save anyway' }))) return
                patchSettings({ owm_key: v })
                setV('')
                toast('Weather key saved')
              }}
            >
              {busy ? 'Checking…' : 'Save'}
            </button>
          </div>
      )}
    </div>
      {!key && (
          <details className="explainer">
            <summary>How to get a free key</summary>
            <ol>
              <li>Create a free account at <a href="https://home.openweathermap.org/users/sign_up" target="_blank" rel="noreferrer noopener">openweathermap.org</a>.</li>
              <li>Open your profile → <b>My API keys</b> and copy the default key.</li>
              <li>Paste it here. The free plan covers a 5-day forecast, plenty for trip planning.</li>
            </ol>
          </details>
      )}
    </>
  )
}

function TaglineField() {
  const tagline = useStore((s) => s.settings.tagline)
  const [v, setV] = useState(tagline)
  return (
    <div className="field">
      <label htmlFor="set-tagline">Tagline<div className="hint">Shown under the Kitted name on the main screen.</div></label>
      <div className="inline-add">
        <input id="set-tagline" value={v} maxLength={60} onChange={(e) => setV(e.target.value)} placeholder="Get in control and get Kitted out" />
        <button className="btn soft" disabled={v.trim() === tagline} onClick={() => { patchSettings({ tagline: v.trim() }); toast('Tagline saved') }}>Save</button>
      </div>
    </div>
  )
}

function DeletedBuiltins() {
  const reg = useRegistry()
  const { categories, lists, sections } = reg.deleted
  const n = categories.length + lists.length + sections.length
  if (!n) return null
  return (
    <details className="explainer">
      <summary>Deleted built-ins ({n})</summary>
      <div className="restore-list">
        {categories.map((c) => <RestoreRow key={c.id} label={`${c.name} (category)`} onRestore={() => restore('categories', c.id)} />)}
        {lists.map((l) => <RestoreRow key={l.id} label={`${l.name} (list)`} onRestore={() => restore('lists', l.id)} />)}
        {sections.map((s) => <RestoreRow key={s.id} label={`${s.name} — ${listLabel(reg, s.list_id)}`} onRestore={() => restore('sections', s.id)} />)}
      </div>
    </details>
  )
}

function RestoreRow({ label, onRestore }: { label: string; onRestore: () => void }) {
  return (
    <div className="restore-row">
      <span>{label}</span>
      <button className="btn soft small" onClick={onRestore}><Icon name="rotate" size={16} /> Restore</button>
    </div>
  )
}

function AdminOnly() {
  const isOwner = useStore((s) => s.isOwner)
  if (!isOwner && !isLocalMode) return null
  return (
    <div className="field admin">
      <label>Admin<div className="hint">Only you see this.</div></label>
      <button className="btn soft" onClick={openDefaultsPreview}><Icon name="eye" size={18} /> View default lists</button>
    </div>
  )
}

function DangerRow({ title, body, label, run }: { title: string; body: string; label: string; run: () => void }) {
  return (
    <div className="field">
      <label>{title}<div className="hint">{body}</div></label>
      <button className="btn danger" onClick={run}>{label}</button>
    </div>
  )
}

function Account() {
  const email = useStore((s) => s.email)
  const sync = useStore((s) => s.sync)
  const pending = useStore((s) => Object.keys(s.outbox).length)
  return (
    <>
      <div className="field">
        <label>
          {isLocalMode ? 'Local mode' : email}
          <div className="hint">
            {isLocalMode
              ? 'No cloud backend configured — data stays in this browser.'
              : sync.state === 'error'
                ? `Sync error: ${sync.error}`
                : sync.state === 'offline'
                  ? `Offline — ${pending} change${pending === 1 ? '' : 's'} waiting to sync`
                  : sync.lastAt
                    ? `Synced ${new Date(sync.lastAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
                    : 'Syncing…'}
          </div>
        </label>
        {!isLocalMode && <button className="iconbtn" onClick={() => void syncNow()} aria-label="Sync now"><Icon name="sync" size={18} /></button>}
      </div>
      {!isLocalMode && (
        <div className="field">
          <label>Password<div className="hint">Changing it signs out your other devices.</div></label>
          <button className="btn soft" onClick={openNewPassword}><Icon name="key" size={18} /> Change password</button>
        </div>
      )}
      {!isLocalMode && (
        <div className="field">
          <label>Sign out<div className="hint">Your lists stay in your account.</div></label>
          <button className="btn" onClick={() => signOut().catch((e: Error) => toast(e.message))}><Icon name="logout" size={18} /> Sign out</button>
        </div>
      )}
    </>
  )
}
