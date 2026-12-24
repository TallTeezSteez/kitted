import { useState } from 'react'
import { desktop, useUpdateStatus } from '../lib/desktop'

/** Desktop app only: shown when an update has downloaded and is ready to install. */
export function UpdateNote() {
  const status = useUpdateStatus()
  const [hidden, setHidden] = useState(false)
  const d = desktop()
  if (!d || hidden || status?.state !== 'ready') return null
  return (
    <div className="update-note" role="status">
      <span>Update ready, restart now?</span>
      <button className="btn primary small" onClick={() => void d.restartToUpdate()}>Restart now</button>
      <button className="btn ghost small" onClick={() => setHidden(true)}>Later</button>
    </div>
  )
}
