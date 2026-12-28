// Accounts. Nobody can sign up on their own: the first account needs the setup code, everyone after that an invite link.
import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'
import { hashPassword } from 'better-auth/crypto'
import type pg from 'pg'
import { starter } from './data.js'
import { pool, transaction } from './db.js'
import { Problem } from './http.js'

const hash = (s: string) => createHash('sha256').update(s).digest('hex')
const same = (a: string, b: string) => timingSafeEqual(Buffer.from(hash(a)), Buffer.from(hash(b)))

export function checkEmail(v: unknown): string {
  const email = typeof v === 'string' ? v.trim().toLowerCase() : ''
  if (email.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Problem(400, 'That email doesn’t look right')
  return email
}
export function checkPassword(v: unknown): string {
  if (typeof v !== 'string' || v.length < 8) throw new Problem(400, 'Use a password of 8 letters or more')
  if (v.length > 128) throw new Problem(400, 'That password is too long')
  return v
}

/** Adds a person who can sign in. The caller adds what they start with. */
export async function addPerson(c: pg.PoolClient, email: string, passwordHash: string, id: string = randomUUID()): Promise<string> {
  const made = await c.query('insert into "user" ("id", "name", "email") values ($1, $2, $2) on conflict do nothing', [id, email])
  if (!made.rowCount) throw new Problem(409, 'That email already has an account. Sign in instead.')
  await c.query(`insert into "account" ("id", "accountId", "providerId", "userId", "password") values ($1, $2, 'credential', $2, $3)`, [randomUUID(), id, passwordHash])
  return id
}

async function setPassword(c: pg.PoolClient, user: string, passwordHash: string) {
  await c.query(`update "account" set "password" = $2, "updatedAt" = now() where "userId" = $1 and "providerId" = 'credential'`, [user, passwordHash])
  await c.query('delete from "session" where "userId" = $1', [user]) // signs out every device, also a thief's
}

export async function isOwner(user: string): Promise<boolean> {
  return !!(await pool.query('select 1 from app_owners where user_id = $1', [user])).rowCount
}
export const hasOwner = async () => !!(await pool.query('select 1 from app_owners limit 1')).rowCount

export async function people() {
  const { rows } = await pool.query(
    `select u."id", u."email", u."createdAt" as created, (o.user_id is not null) as owner from "user" u left join app_owners o on o.user_id = u."id" order by u."createdAt"`,
  )
  return rows
}

/** A link that works once: an invite for a week, a password reset for a day. */
export async function makeLink(kind: 'invite' | 'reset', user: string | null = null): Promise<string> {
  const token = randomBytes(24).toString('base64url')
  await pool.query("delete from links where expires_at < now()")
  if (kind === 'reset' && !(await pool.query('select 1 from "user" where "id" = $1', [user])).rowCount) throw new Problem(404, 'That person isn’t here any more')
  await pool.query('insert into links values ($1, $2, $3, now() + make_interval(days => $4))', [hash(token), kind, user, kind === 'invite' ? 7 : 1])
  return token
}

async function useLink(c: pg.PoolClient, kind: string, token: unknown): Promise<string | null> {
  const { rows } = await c.query('delete from links where token_hash = $1 and kind = $2 and expires_at > now() returning user_id', [hash(String(token)), kind])
  if (!rows.length) throw new Problem(403, 'That link was already used or is too old. Ask for a new one.')
  return rows[0].user_id
}

export async function join(body: Record<string, unknown>): Promise<string> {
  const email = checkEmail(body.email)
  const password = await hashPassword(checkPassword(body.password))
  await transaction(async (c) => {
    await useLink(c, 'invite', body.token)
    await starter(c, await addPerson(c, email, password))
  })
  return email
}

export async function reset(body: Record<string, unknown>): Promise<string> {
  const password = await hashPassword(checkPassword(body.password))
  return transaction(async (c) => {
    const user = (await useLink(c, 'reset', body.token))!
    await setPassword(c, user, password)
    return (await c.query('select "email" from "user" where "id" = $1', [user])).rows[0].email as string
  })
}

/** SETUP_CODE from the settings, or one made for a home install and printed in its log. */
export async function setupCode(): Promise<string | null> {
  if (process.env.SETUP_CODE) return process.env.SETUP_CODE
  return (await pool.query("select value from app_values where key = 'setup_code'")).rows[0]?.value ?? null
}
export async function makeSetupCode(): Promise<string | null> {
  if (process.env.SETUP_CODE || (await hasOwner())) return null
  await pool.query("insert into app_values values ('setup_code', $1) on conflict do nothing", [randomBytes(9).toString('base64url')])
  return setupCode()
}

/** With the setup code: makes the owner's account, or gives an owner who is locked out a new password. */
export async function setup(body: Record<string, unknown>): Promise<string> {
  const code = await setupCode()
  if (!code || typeof body.code !== 'string' || !same(body.code.trim(), code)) throw new Problem(403, 'That setup code isn’t right')
  const email = checkEmail(body.email)
  const password = await hashPassword(checkPassword(body.password))
  await transaction(async (c) => {
    await c.query("select pg_advisory_xact_lock(hashtext('kitted-owner'))")
    const owners = (await c.query('select u."id", u."email" from app_owners o join "user" u on u."id" = o.user_id')).rows
    const me = owners.find((o) => o.email === email)
    if (me) return setPassword(c, me.id, password)
    if (owners.length) throw new Problem(403, 'This Kitted already has an owner. Ask them for an invite.')
    const id = await addPerson(c, email, password)
    await starter(c, id)
    await c.query('insert into app_owners values ($1)', [id])
    await c.query("delete from app_values where key = 'setup_code'")
  })
  return email
}

export async function removePerson(user: string) {
  await pool.query('delete from "user" where "id" = $1', [user])
}
