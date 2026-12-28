// Everything a person owns, read and written. Every query is tied to the signed-in user's id; the id a client sends is ignored.
import type pg from 'pg'
import { pool, transaction, type Db } from './db.js'
import { Problem } from './http.js'

/** Parents before children, with the columns a client may write. */
export const COLUMNS = {
  categories: ['id', 'name', 'icon', 'position', 'builtin_key', 'deleted_at', 'updated_at'],
  lists: ['id', 'category_id', 'name', 'kind', 'system', 'position', 'builtin_key', 'deleted_at', 'updated_at'],
  sections: ['id', 'list_id', 'name', 'note', 'position', 'builtin_key', 'deleted_at', 'updated_at'],
  items: ['id', 'section_id', 'name', 'qty', 'price', 'link', 'photo', 'notes', 'weight_oz', 'checked', 'scale', 'condition', 'attachments',
    'ammo_used', 'tag_ids', 'position', 'builtin_key', 'deleted_at', 'updated_at'],
  tags: ['id', 'name', 'color', 'icon', 'position', 'builtin_key', 'deleted_at', 'updated_at'],
  trips: ['id', 'name', 'trip_date', 'config', 'created_at', 'updated_at'],
  shopping_items: ['id', 'name', 'qty', 'price', 'link', 'source', 'in_cart', 'position', 'updated_at'],
  rules: ['id', 'condition', 'message', 'add_to_shopping', 'enabled', 'position', 'updated_at'],
} as const
export type Table = keyof typeof COLUMNS
export const TABLES = Object.keys(COLUMNS) as Table[]
const SETTINGS = ['theme', 'advanced', 'base_hue', 'tagline', 'zip', 'owm_key', 'show_weights', 'onboarded', 'vehicles', 'calc', 'gas', 'updated_at']

type Row = Record<string, unknown>
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const PAGE = 2_000_000 // photos live in the rows, and hosts cap an answer at about 4 MB

const list = (cols: readonly string[], from = '') => cols.map((c) => `${from}"${c}"`).join(', ')

/** The first call gives settings, every small table and the first items. `next` asks for more items. */
export async function read(user: string, after: string | null) {
  if (after && !UUID.test(after)) throw new Problem(400, 'Bad page')
  const cols = COLUMNS.items
  const { rows } = await pool.query(
    `select ${list(cols)} from (
       select ${list(cols)}, sum(size) over (order by id) - size as before from (
         select ${list(cols)}, coalesce(octet_length(photo), 0) + coalesce(octet_length(notes), 0) + 700 as size
         from items where user_id = $1 and ($2::uuid is null or id > $2::uuid)
       ) a
     ) b where before < $3 order by id limit 1001`,
    [user, after, PAGE],
  )
  // one more look tells whether anything is left
  const items = rows.slice(0, 1000)
  const last = items.at(-1)?.id as string | undefined
  const more = last ? (await pool.query('select 1 from items where user_id = $1 and id > $2 limit 1', [user, last])).rowCount : 0
  const next = more ? last : null
  if (after) return { tables: { items }, next }
  const small = TABLES.filter((t) => t !== 'items')
  const [settings, owner, ...rest] = await Promise.all([
    pool.query(`select ${list([...SETTINGS, 'seeded'])} from settings where user_id = $1`, [user]),
    pool.query('select 1 from app_owners where user_id = $1', [user]),
    ...small.map((t) => pool.query(`select ${list(COLUMNS[t])} from ${t} where user_id = $1`, [user])),
  ])
  return {
    settings: settings.rows[0] ?? null,
    isOwner: !!owner.rowCount,
    tables: { items, ...Object.fromEntries(small.map((t, i) => [t, rest[i].rows])) },
    next,
  }
}

/** Adds or updates rows. Refuses a row whose id belongs to someone else. */
export async function upsert(db: Db, user: string, table: Table, rows: Row[]) {
  // rows can miss a column (an older copy of the app): those go in on their own, so the database fills in its default
  const groups = new Map<string, Row[]>()
  for (const r of rows) {
    if (!r || typeof r !== 'object' || typeof r.id !== 'string' || !UUID.test(r.id)) throw new Problem(400, 'A row has no good id')
    const cols = COLUMNS[table].filter((c) => r[c] !== undefined).join()
    groups.set(cols, [...(groups.get(cols) ?? []), r])
  }
  for (const [key, group] of groups) {
    const cols = key.split(',')
    const change = cols.filter((c) => c !== 'id').map((c) => `"${c}" = excluded."${c}"`)
    const { rowCount } = await db.query(
      `insert into ${table} as t (user_id, ${list(cols)}) select $1, ${list(cols)} from jsonb_populate_recordset(null::${table}, $2::jsonb)
       on conflict (id) do update set ${change.join(', ') || 'id = excluded.id'} where t.user_id = excluded.user_id`,
      [user, JSON.stringify(group)],
    )
    if (rowCount !== group.length) throw new Problem(409, 'That id is already taken')
  }
}

export async function writeSettings(db: Db, user: string, row: Row) {
  const cols = SETTINGS.filter((c) => row[c] !== undefined)
  if (!cols.length) return
  await db.query(
    `insert into settings (user_id, ${list(cols)}) select $1, ${list(cols)} from jsonb_populate_record(null::settings, $2::jsonb)
     on conflict (user_id) do update set ${cols.map((c) => `"${c}" = excluded."${c}"`).join(', ')}`,
    [user, JSON.stringify(row)],
  )
}

/** One batch of changes from the app, all or nothing. */
export async function write(user: string, body: Row) {
  const upserts = (body.upserts ?? {}) as Record<string, Row[]>
  const deletes = (body.deletes ?? {}) as Record<string, string[]>
  for (const [t, rows] of [...Object.entries(upserts), ...Object.entries(deletes)]) {
    if (!TABLES.includes(t as Table) || !Array.isArray(rows)) throw new Problem(400, 'Unknown table')
  }
  await transaction(async (c) => {
    if (body.settings && typeof body.settings === 'object') await writeSettings(c, user, body.settings as Row)
    for (const t of TABLES) if (upserts[t]?.length) await upsert(c, user, t, upserts[t])
    for (const t of [...TABLES].reverse()) {
      if (!deletes[t]?.length) continue
      if (!deletes[t].every((id) => typeof id === 'string' && UUID.test(id))) throw new Problem(400, 'Bad id')
      await c.query(`delete from ${t} where user_id = $1 and id = any($2::uuid[])`, [user, deletes[t]])
    }
  })
}

/** True for the first caller only, so two tabs signing in at once don't both add the starter lists. */
export async function claimSeed(user: string): Promise<boolean> {
  return !!(await pool.query('update settings set seeded = true where user_id = $1 and not seeded', [user])).rowCount
}

/** What every new account starts with. The tags mirror BUILTIN_TAGS in src/catalog/structure.ts. */
export async function starter(c: pg.PoolClient, user: string) {
  await c.query('insert into settings (user_id) values ($1)', [user])
  await c.query(
    `insert into tags (id, user_id, name, color, icon, position, builtin_key) values
     (gen_random_uuid(), $1, 'Maintenance', 'amber', 'wrench', 1, 'maintenance'),
     (gen_random_uuid(), $1, 'Charge', 'blue', 'battery', 2, 'charge'),
     (gen_random_uuid(), $1, 'Wash', 'teal', 'droplet', 3, 'wash')`,
    [user],
  )
}
