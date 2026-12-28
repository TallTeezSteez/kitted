import { useCallback, useEffect, useState } from 'react'
import { api, type Person } from '../../lib/cloud'
import { useStore } from '../../state/store'
import { Icon } from '../../ui/Icon'
import { confirmDialog, openSheet, toast } from '../../ui/overlay'

/** Owner only: who can sign in here. */
export function People() {
  const me = useStore((s) => s.userId)
  const [people, setPeople] = useState<Person[] | null>(null)
  const load = useCallback(() => {
    api<{ people: Person[] }>('GET', '/api/people').then((r) => setPeople(r.people)).catch((e: Error) => toast(e.message))
  }, [])
  useEffect(load, [load])

  const share = async (kind: 'join' | 'reset', person?: Person) => {
    try {
      const { token } = await api<{ token: string }>('POST', '/api/people', person ? { user: person.id } : {})
      openSheet((close) => <LinkSheet close={close} url={`${window.location.origin}/#${kind}=${token}`} person={person} />)
    } catch (e) {
      toast((e as Error).message)
    }
  }
  const remove = async (p: Person) => {
    if (!(await confirmDialog({ title: `Remove ${p.email}?`, body: 'Their account, lists, trips and settings are erased for good.', confirm: 'Remove', danger: true, typeToConfirm: 'DELETE' }))) return
    await api('DELETE', `/api/people?id=${encodeURIComponent(p.id)}`).then(load, (e: Error) => toast(e.message))
  }

  return (
    <>
      <div className="field">
        <label>Invite someone<div className="hint">Makes a link for one person, good for a week. Everyone has their own gear; nobody sees yours.</div></label>
        <button className="btn primary" onClick={() => void share('join')}><Icon name="plus" size={18} /> Make an invite link</button>
      </div>
      {people?.map((p) => (
        <div className="field" key={p.id}>
          <label>{p.email}<div className="hint">{p.owner ? 'Owner' : 'Invited'} · since {new Date(p.created).toLocaleDateString()}</div></label>
          {p.id !== me && (
            <div className="cluster">
              <button className="btn soft small" onClick={() => void share('reset', p)}>New password link</button>
              <button className="btn danger small" onClick={() => void remove(p)}>Remove</button>
            </div>
          )}
        </div>
      ))}
    </>
  )
}

function LinkSheet({ url, person, close }: { url: string; person?: Person; close: () => void }) {
  return (
    <div className="dialog">
      <header>
        <h2 className="dlg-title">{person ? 'New password link' : 'Invite link'}</h2>
        <span className="grow" />
        <button type="button" className="iconbtn" onClick={close} aria-label="Close"><Icon name="x" size={18} /></button>
      </header>
      <div className="bodypad stack">
        <p className="dialog-body">{person ? `Send this to ${person.email}. It works once, for one day.` : 'Send this to one person. It works once, for a week.'} You won’t see it again after closing this.</p>
        <label className="formfield"><span>Link</span><input readOnly value={url} onFocus={(e) => e.target.select()} /></label>
      </div>
      <footer>
        <span className="grow" />
        <button className="btn" onClick={close}>Close</button>
        <button
          className="btn primary"
          onClick={() => navigator.clipboard?.writeText(url).then(() => toast('Link copied'), () => toast('Select the link and copy it')) ?? toast('Select the link and copy it')}
        >
          <Icon name="copy" size={18} /> Copy link
        </button>
      </footer>
    </div>
  )
}
