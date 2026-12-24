import { useState } from 'react'
import { supabase } from '../../lib/supabase'
import { Icon } from '../../ui/Icon'
import { Logo } from '../../ui/Logo'

type Mode = 'signin' | 'signup' | 'reset'

export function AuthScreen() {
  const [mode, setMode] = useState<Mode>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ kind: 'error' | 'ok'; text: string } | null>(null)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!supabase) return
    setBusy(true)
    setMsg(null)
    try {
      if (mode === 'signin') {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) throw error
      } else if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin } })
        if (error) throw error
        if (!data.session) setMsg({ kind: 'ok', text: 'Check your email to confirm your account, then sign in.' })
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin })
        if (error) throw error
        setMsg({ kind: 'ok', text: 'If that email has an account, a reset link is on its way.' })
      }
    } catch (err) {
      setMsg({ kind: 'error', text: (err as Error).message })
    } finally {
      setBusy(false)
    }
  }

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
        <div className="segmented">
          <button className={mode === 'signin' ? 'on' : ''} onClick={() => setMode('signin')}>Sign in</button>
          <button className={mode === 'signup' ? 'on' : ''} onClick={() => setMode('signup')}>Create account</button>
        </div>
        <form onSubmit={submit} className="auth-form">
          <label className="formfield">
            <span>Email</span>
            <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
          </label>
          {mode !== 'reset' && (
            <label className="formfield">
              <span>Password</span>
              <input
                type="password"
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                required
                minLength={mode === 'signup' ? 8 : undefined}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
          )}
          {msg && <p className={`hint ${msg.kind === 'error' ? 'error' : 'ok'}`}>{msg.text}</p>}
          <button className="btn primary wide" disabled={busy}>
            {busy ? 'One sec…' : mode === 'signin' ? 'SIGN IN' : mode === 'signup' ? 'CREATE ACCOUNT' : 'SEND RESET LINK'}
          </button>
          {mode === 'signin' && <button type="button" className="btn link" onClick={() => setMode('reset')}>Forgot password?</button>}
          {mode === 'reset' && <button type="button" className="btn link" onClick={() => setMode('signin')}>Back to sign in</button>}
        </form>
      </div>
    </div>
  )
}

export function NewPassword({ close }: { close: () => void }) {
  const [pw, setPw] = useState('')
  const [err, setErr] = useState<string | null>(null)
  return (
    <form
      className="dialog"
      onSubmit={async (e) => {
        e.preventDefault()
        const { error } = await supabase!.auth.updateUser({ password: pw })
        if (error) setErr(error.message)
        else close()
      }}
    >
      <header>
        <h2 className="dlg-title">Choose a new password</h2>
        <span className="grow" />
        <button type="button" className="iconbtn" onClick={close} aria-label="Close"><Icon name="x" size={18} /></button>
      </header>
      <div className="bodypad stack">
        <label className="formfield"><span>New password</span><input type="password" autoComplete="new-password" minLength={8} required value={pw} onChange={(e) => setPw(e.target.value)} autoFocus /></label>
      {err && <p className="hint error">{err}</p>}
      </div>
      <footer>
        <span className="grow" /><button className="btn primary" type="submit">Save password</button></footer>
    </form>
  )
}
