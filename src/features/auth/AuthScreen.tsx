import { useEffect, useState } from 'react'
import { api, signIn } from '../../lib/cloud'
import { enter } from '../../state/sync'
import { Icon } from '../../ui/Icon'
import { Logo } from '../../ui/Logo'
import { confirmDialog, openSheet, toast } from '../../ui/overlay'

/** Nobody signs up on their own. join and reset come from a link (#join=…), setup makes the owner's account. */
type Mode = 'signin' | 'join' | 'reset' | 'setup'

const link = /^#(join|reset)=([\w-]+)$/

const WORDS: Record<Mode, { title: string; hint: string; go: string }> = {
  signin: { title: 'Sign in', hint: '', go: 'SIGN IN' },
  join: { title: 'You’re invited', hint: 'Pick the email and password you want to sign in with.', go: 'CREATE ACCOUNT' },
  reset: { title: 'Choose a new password', hint: 'This signs you out on your other devices.', go: 'SAVE PASSWORD' },
  setup: { title: 'Set up Kitted', hint: 'Makes the owner’s account, or gives the owner a new password. The setup code is in the server’s settings or its log.', go: 'CONTINUE' },
}

export function AuthScreen() {
  const [from] = useState(() => link.exec(window.location.hash))
  const [mode, setMode] = useState<Mode>((from?.[1] as Mode) ?? (window.location.hash === '#setup' ? 'setup' : 'signin'))
  const [canSetup, setCanSetup] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    api<{ needsSetup: boolean; canMove: boolean; canSetup: boolean }>('GET', '/api/config')
      .then((c) => {
        setCanSetup(c.canSetup)
        if (c.needsSetup && !c.canMove && c.canSetup && !from) setMode('setup')
      })
      .catch(() => {})
  }, [from])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy('One sec…')
    setError(null)
    try {
      let moved: Record<string, number> | null = null
      if (mode === 'signin') moved = await signIn(email, password, () => setBusy('Bringing your gear over…'))
      else if (mode === 'setup') await api('POST', '/api/setup', { code, email, password })
      else await api('POST', `/api/${mode}`, { token: from?.[2], email, password })
      if (window.location.hash && !window.location.hash.startsWith('#/')) history.replaceState(null, '', '/')
      await enter()
      if (moved) showMoved(moved)
    } catch (err) {
      setError((err as Error).message)
      setBusy(null)
    }
  }

  const w = WORDS[mode]
  const fresh = mode !== 'signin'
  return (
    <div className="auth">
      <div className="auth-card">
        <div className="brand big">
          <Logo size={56} />
          <div>
            <div className="wordmark">KITTED</div>
            <div className="tagline">Get in control and get Kitted out</div>
          </div>
        </div>
        <div>
          <h1 className="dlg-title">{w.title}</h1>
          {w.hint && <p className="hint">{w.hint}</p>}
        </div>
        <form onSubmit={submit} className="auth-form">
          {mode === 'setup' && (
            <label className="formfield">
              <span>Setup code</span>
              <input autoComplete="off" required value={code} onChange={(e) => setCode(e.target.value)} />
            </label>
          )}
          {mode !== 'reset' && (
            <label className="formfield">
              <span>Email</span>
              <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
            </label>
          )}
          <label className="formfield">
            <span>{fresh ? 'New password (8 letters or more)' : 'Password'}</span>
            <input
              type="password"
              autoComplete={fresh ? 'new-password' : 'current-password'}
              required
              minLength={fresh ? 8 : undefined}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          {error && <p className="hint error" role="alert">{error}</p>}
          <button className="btn primary wide" disabled={!!busy}>{busy ?? w.go}</button>
          {mode === 'signin' && (
            <details className="explainer">
              <summary>Forgot your password, or new here?</summary>
              <p className="hint">Kitted is invite only. The person who runs it can send you a link to join or to pick a new password.</p>
              {canSetup && <button type="button" className="btn link" onClick={() => setMode('setup')}>I have a setup code</button>}
            </details>
          )}
          {fresh && <button type="button" className="btn link" onClick={() => { setMode('signin'); setError(null) }}>Back to sign in</button>}
        </form>
      </div>
    </div>
  )
}

const NAMES: [string, string][] = [
  ['items', 'items'], ['lists', 'lists'], ['sections', 'sections'], ['categories', 'categories'], ['trips', 'saved trips'], ['shopping_items', 'shopping list items'], ['rules', 'reminders'],
]

/** What came over, counted by the server on both sides before it was saved. */
function showMoved(moved: Record<string, number>) {
  void confirmDialog({
    title: 'Your gear is here',
    body: (
      <>
        <p>Everything was copied and counted, and nothing is missing:</p>
        <ul>{NAMES.filter(([k]) => moved[k]).map(([k, name]) => <li key={k}><b>{moved[k]}</b> {name}</li>)}</ul>
        <p>Same email and password as before.</p>
      </>
    ),
    confirm: 'Got it',
    notice: true,
  })
}

export const openNewPassword = () => openSheet((close) => <NewPassword close={close} />)

function NewPassword({ close }: { close: () => void }) {
  const [old, setOld] = useState('')
  const [pw, setPw] = useState('')
  const [err, setErr] = useState<string | null>(null)
  return (
    <form
      className="dialog"
      onSubmit={async (e) => {
        e.preventDefault()
        try {
          await api('POST', '/api/auth/change-password', { currentPassword: old, newPassword: pw, revokeOtherSessions: true })
          close()
          toast('Password changed')
        } catch (e2) {
          setErr((e2 as Error).message)
        }
      }}
    >
      <header>
        <h2 className="dlg-title">Change password</h2>
        <span className="grow" />
        <button type="button" className="iconbtn" onClick={close} aria-label="Close"><Icon name="x" size={18} /></button>
      </header>
      <div className="bodypad stack">
        <label className="formfield"><span>Password now</span><input type="password" autoComplete="current-password" required value={old} onChange={(e) => setOld(e.target.value)} autoFocus /></label>
        <label className="formfield"><span>New password (8 letters or more)</span><input type="password" autoComplete="new-password" minLength={8} required value={pw} onChange={(e) => setPw(e.target.value)} /></label>
        {err && <p className="hint error" role="alert">{err}</p>}
      </div>
      <footer>
        <span className="grow" />
        <button type="button" className="btn" onClick={close}>Cancel</button>
        <button className="btn primary" type="submit">Save password</button>
      </footer>
    </form>
  )
}
