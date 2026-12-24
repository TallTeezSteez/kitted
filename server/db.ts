// One small pool on any plain Postgres: Neon, or the one in docker-compose.yml.
import { randomBytes } from 'node:crypto'
import pg from 'pg'
import { STEPS } from './schema.js'

// Plain dates stay text ("2026-07-04"). Turned into a Date they would shift by the time zone.
pg.types.setTypeParser(1082, (v) => v)

/** A preview link gets its own copy of everything, so trying a change never touches the real data. */
const schema = process.env.DB_SCHEMA || (process.env.VERCEL_ENV === 'preview' ? 'preview' : 'kitted')
if (!/^[a-z_]{1,40}$/.test(schema)) throw new Error('DB_SCHEMA may only have small letters and _')

// The direct address, because Neon's shared one forgets which schema we picked.
const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL
export const hasDatabase = !!url

export const pool = new pg.Pool({
  connectionString: url,
  max: 4,
  idleTimeoutMillis: 10_000,
  connectionTimeoutMillis: 15_000,
  onConnect: (c) => c.query(`set search_path to "${schema}"`),
})
pool.on('error', (e) => console.error('database connection dropped:', e.message))

export type Db = pg.Pool | pg.PoolClient

export async function transaction<T>(work: (c: pg.PoolClient) => Promise<T>): Promise<T> {
  const c = await pool.connect()
  try {
    await c.query('begin')
    const out = await work(c)
    await c.query('commit')
    return out
  } catch (e) {
    await c.query('rollback').catch(() => {})
    throw e
  } finally {
    c.release()
  }
}

let ready: Promise<string> | null = null

/** Brings the database up to date and gives back the key that signs sessions. */
export function prepare(): Promise<string> {
  ready ??= setUp().catch((e) => {
    ready = null
    throw e
  })
  return ready
}

async function setUp(): Promise<string> {
  return transaction(async (c) => {
    // several copies of the app can start at once; only one sets up
    await c.query("select pg_advisory_xact_lock(hashtext('kitted-setup'))")
    await c.query(`create schema if not exists "${schema}"`)
    await c.query('create table if not exists schema_version (version integer not null)')
    const { rows } = await c.query('select version from schema_version')
    const at: number = rows[0]?.version ?? 0
    if (at > STEPS.length) throw new Error('The database is newer than this version of Kitted. Update the app.')
    for (const step of STEPS.slice(at)) await c.query(step)
    if (!rows.length) await c.query('insert into schema_version values ($1)', [STEPS.length])
    else if (at < STEPS.length) await c.query('update schema_version set version = $1', [STEPS.length])
    if (process.env.AUTH_SECRET) return process.env.AUTH_SECRET
    await c.query("insert into app_values values ('auth_secret', $1) on conflict do nothing", [randomBytes(32).toString('base64url')])
    return (await c.query("select value from app_values where key = 'auth_secret'")).rows[0].value as string
  })
}

/** Counts tries per key. True while there are tries left. */
export async function allowed(key: string, max: number, seconds: number): Promise<boolean> {
  const { rows } = await pool.query(
    `insert into hits as h values ($1, 1, now() + make_interval(secs => $2))
     on conflict (key) do update set
       count = case when h.resets_at < now() then 1 else h.count + 1 end,
       resets_at = case when h.resets_at < now() then excluded.resets_at else h.resets_at end
     returning count`,
    [key, seconds],
  )
  if (Math.random() < 0.02) await pool.query("delete from hits where resets_at < now() - interval '1 day'")
  return rows[0].count <= max
}
