// The one-time move from the old Supabase backend. Someone signs in with the email and password they already had; that proves
// who they are, their rows are copied, counted and saved in one go, and from then on they're here. Nothing is changed or removed there.
// Only accounts from before the app became invite-only can move. Delete this file once everyone is over.
import { hashPassword } from 'better-auth/crypto'
import { COLUMNS, TABLES, upsert, writeSettings, type Table } from './data.js'
import { pool, transaction } from './db.js'
import { Problem } from './http.js'
import { addPerson, checkEmail } from './people.js'

const URL_ = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
const KEY = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY
const UNTIL = Date.parse(process.env.MOVE_BEFORE || '2026-12-24T16:00:00Z')
export const canMove = !!(URL_ && KEY)

type Row = Record<string, unknown>
const WRONG = 'That email and password don’t match'

export async function move(body: Record<string, unknown>): Promise<{ email: string; moved: Record<string, number> }> {
  const email = checkEmail(body.email)
  const password = typeof body.password === 'string' ? body.password : ''
  if (!canMove || !password || (await pool.query('select 1 from "user" where "email" = $1', [email])).rowCount) throw new Problem(401, WRONG)

  const ask = (path: string, init: RequestInit = {}, token = KEY!) =>
    fetch(URL_ + path, { ...init, signal: AbortSignal.timeout(30_000), headers: { apikey: KEY!, authorization: `Bearer ${token}`, 'content-type': 'application/json', ...init.headers } })
  const res = await ask('/auth/v1/token?grant_type=password', { method: 'POST', body: JSON.stringify({ email, password }) })
  if (res.status >= 500) throw new Problem(502, 'The old server didn’t answer. Try again in a minute.')
  if (!res.ok) throw new Problem(401, WRONG)
  const { access_token: token, user } = (await res.json()) as { access_token: string; user: { id: string; created_at: string } }
  if (!(Date.parse(user.created_at) < UNTIL)) throw new Problem(403, 'This Kitted is invite only now. Ask the owner for an invite.')

  const all = async (table: string, order = 'id'): Promise<Row[]> => {
    const rows: Row[] = []
    for (;;) {
      const page = await ask(`/rest/v1/${table}?select=*&order=${order}&limit=200&offset=${rows.length}`, { headers: { prefer: 'count=exact' } }, token)
      if (!page.ok) throw new Problem(502, 'Couldn’t read everything from the old server, so nothing was moved. Try again.')
      const got = (await page.json()) as Row[]
      rows.push(...got)
      const total = Number(page.headers.get('content-range')?.split('/')[1])
      if (rows.length >= total) return rows
      if (!got.length || Number.isNaN(total)) throw new Problem(502, 'The old server gave back less than it has, so nothing was moved. Try again.')
    }
  }

  const passwordHash = await hashPassword(password)
  const [settings, owner] = [await all('settings', 'user_id'), await all('app_owners', 'user_id')]
  const moved: Record<string, number> = {}
  await transaction(async (c) => {
    // the same id as before, so changes still waiting on a device are sent along afterwards
    await addPerson(c, email, passwordHash, user.id)
    await c.query('insert into settings (user_id, seeded) values ($1, true)', [user.id])
    if (settings[0]) await writeSettings(c, user.id, settings[0])
    if (owner.length) await c.query('insert into app_owners values ($1)', [user.id])
    for (const table of TABLES) {
      const rows = await all(table)
      for (let i = 0; i < rows.length; i += 100) await upsert(c, user.id, table as Table, rows.slice(i, i + 100).map((r) => Object.fromEntries(COLUMNS[table].map((k) => [k, r[k]]))))
      const { rows: n } = await c.query(`select count(*)::int as n from ${table} where user_id = $1`, [user.id])
      if (n[0].n !== rows.length) throw new Error(`move: ${table} has ${n[0].n} rows, expected ${rows.length}`)
      moved[table] = rows.length
    }
  })
  return { email, moved }
}
