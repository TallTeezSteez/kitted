// Runs the real server against a real Postgres (DATABASE_URL, a throwaway one) and a pretend old Supabase.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import { after, before, test } from 'node:test'
import pg from 'pg'

const DB = process.env.DATABASE_URL || 'postgres://postgres@localhost:5544/scratch'
const SCHEMA = 'kitted_test'
const PORT = 8799
const BASE = `http://localhost:${PORT}`
const db = new pg.Client(DB)
let server
let log = ''

// ─── the pretend old server ───
const OLD = { id: randomUUID(), email: 'old@example.com', password: 'old-password', created_at: '2026-10-01T00:00:00Z' }
const LATE = { id: randomUUID(), email: 'late@example.com', password: 'late-password', created_at: '2027-01-01T00:00:00Z' }
const cat = randomUUID(), list = randomUUID(), section = randomUUID()
const stamp = '2026-11-01T00:00:00.123456+00:00'
const old = {
  settings: [{ user_id: OLD.id, theme: 'dark', advanced: false, zip: '00000', vehicles: { truck: { mpg: 9 } }, seeded: true, updated_at: stamp }],
  app_owners: [{ user_id: OLD.id }],
  categories: [{ id: cat, user_id: OLD.id, name: 'Truck', icon: null, position: 1, builtin_key: 'truck', deleted_at: null, updated_at: stamp }],
  lists: [{ id: list, user_id: OLD.id, category_id: cat, name: 'Camp', kind: 'gear', system: null, position: 1, builtin_key: null, deleted_at: null, updated_at: stamp }],
  sections: [{ id: section, user_id: OLD.id, list_id: list, name: 'Kitchen', note: null, position: 1, builtin_key: null, deleted_at: null, updated_at: stamp }],
  items: Array.from({ length: 450 }, (_, i) => ({
    id: randomUUID(), user_id: OLD.id, section_id: section, name: `Item ${i} “ü”`, qty: 2, price: 3.49, link: null, photo: i < 60 ? `data:image/jpeg;base64,${'A'.repeat(100_000)}` : null,
    notes: null, weight_oz: 1.25, checked: i % 2 === 0, scale: null, condition: null, attachments: ['a', 'b "c"'], ammo_used: null, tag_ids: [], position: i, builtin_key: null, deleted_at: null, updated_at: stamp,
  })),
  tags: [], trips: [{ id: randomUUID(), user_id: OLD.id, name: 'July', trip_date: '2026-07-04', config: { nights: 2 }, created_at: stamp, updated_at: stamp }], shopping_items: [], rules: [],
}
let lie = false // when true, the old server claims to have more rows than it hands out
const fake = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x')
  const send = (status, body, headers = {}) => res.writeHead(status, { 'content-type': 'application/json', ...headers }).end(JSON.stringify(body))
  if (url.pathname === '/auth/v1/token') {
    let body = ''
    for await (const c of req) body += c
    const { email, password } = JSON.parse(body)
    const who = [OLD, LATE].find((u) => u.email === email && u.password === password)
    return who ? send(200, { access_token: `token-${who.id}`, user: { id: who.id, created_at: who.created_at } }) : send(400, { error: 'nope' })
  }
  if (req.headers.authorization !== `Bearer token-${OLD.id}`) return send(401, {})
  const rows = old[url.pathname.split('/').pop()]
  const from = Number(url.searchParams.get('offset'))
  const page = rows.slice(from, from + Number(url.searchParams.get('limit')))
  send(200, page, { 'content-range': `${from}-${from + page.length}/${rows.length + (lie ? 1 : 0)}` })
})

// ─── a browser, more or less ───
class Person {
  cookie = ''
  async call(method, path, body, headers = {}) {
    const res = await fetch(BASE + path, {
      method,
      headers: { origin: BASE, cookie: this.cookie, ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...headers },
      body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    })
    for (const c of res.headers.getSetCookie()) {
      const [pair] = c.split(';')
      const [name] = pair.split('=')
      this.cookie = [...this.cookie.split('; ').filter((x) => x && !x.startsWith(`${name}=`)), pair].join('; ')
      this.lastSet = c
    }
    return { status: res.status, body: await res.json().catch(() => null) }
  }
  async ok(method, path, body, headers) {
    const r = await this.call(method, path, body, headers)
    assert.equal(r.status, 200, `${method} ${path}: ${r.status} ${JSON.stringify(r.body)?.slice(0, 200)}`)
    return r.body
  }
  async everything() {
    const first = await this.ok('GET', '/api/data')
    const items = [...first.tables.items]
    let pages = 1
    for (let next = first.next; next; pages++) {
      const p = await this.ok('GET', `/api/data?after=${next}`)
      items.push(...p.tables.items)
      next = p.next
    }
    return { ...first, items, pages }
  }
}
const signIn = async (email, password) => {
  const p = new Person()
  return Object.assign(p, { result: await p.call('POST', '/api/auth/sign-in/email', { email, password }) })
}
const forgetTries = () => db.query(`delete from ${SCHEMA}.hits; delete from ${SCHEMA}."rateLimit"`)

async function start() {
  server = spawn('node', ['dist-server/server.mjs'], {
    env: { ...process.env, DATABASE_URL: DB, DATABASE_URL_UNPOOLED: '', DB_SCHEMA: SCHEMA, PORT, SUPABASE_URL: 'http://localhost:8798', SUPABASE_ANON_KEY: 'anon', ANTHROPIC_API_KEY: '', SETUP_CODE: '', AUTH_SECRET: '', APP_URL: '' },
  })
  const out = (d) => { log += d }
  server.stdout.on('data', out)
  server.stderr.on('data', out)
  for (let i = 0; i < 100; i++) {
    if (await fetch(`${BASE}/api/config`).then((r) => r.ok, () => false)) return
    await new Promise((r) => setTimeout(r, 100))
  }
  throw new Error(`the server didn't start:\n${log}`)
}
const stop = () => new Promise((r) => (server.once('exit', r), server.kill()))

before(async () => {
  await db.connect()
  await db.query(`drop schema if exists ${SCHEMA} cascade`)
  await new Promise((r) => fake.listen(8798, r))
  await start()
})
after(async () => {
  await stop()
  await db.query(`drop schema if exists ${SCHEMA} cascade`)
  await db.end()
  fake.close()
})

let owner, guest

test('nobody gets in without an account', async () => {
  const p = new Person()
  for (const [m, path] of [['GET', '/api/data'], ['GET', '/api/me'], ['GET', '/api/people'], ['POST', '/api/data'], ['POST', '/api/estimate'], ['DELETE', '/api/me'], ['DELETE', '/api/people?id=x']]) {
    assert.equal((await p.call(m, path, m === 'POST' ? {} : undefined)).status, 401, `${m} ${path}`)
  }
  assert.equal((await p.call('POST', '/api/auth/sign-up/email', { email: 'x@example.com', password: 'password1', name: 'x' })).status, 404)
  assert.equal((await p.call('POST', '/api/join', { token: 'made-up', email: 'x@example.com', password: 'password1' })).status, 403)
  assert.equal((await p.call('POST', '/api/setup', { code: 'guess', email: 'x@example.com', password: 'password1' })).status, 403)
})

test('the old account moves over whole, with the same password', async () => {
  const p = new Person()
  assert.equal((await p.call('POST', '/api/move', { email: OLD.email, password: 'wrong' })).status, 401)
  assert.equal((await p.call('POST', '/api/move', { email: LATE.email, password: LATE.password })).status, 403, 'made after it became invite only')
  lie = true
  assert.equal((await p.call('POST', '/api/move', { email: OLD.email, password: OLD.password })).status, 502)
  assert.equal((await db.query(`select 1 from ${SCHEMA}."user"`)).rowCount, 0, 'a half move leaves nothing behind')
  lie = false
  const { moved } = await p.ok('POST', '/api/move', { email: OLD.email.toUpperCase(), password: OLD.password })
  assert.equal(moved.items, 450)
  assert.match(p.lastSet, /HttpOnly/i)
  assert.match(p.lastSet, /SameSite=Lax/i)
  assert.deepEqual(await p.ok('GET', '/api/me'), { id: OLD.id, email: OLD.email })

  const all = await p.everything()
  assert.ok(all.pages > 1, 'photos are sent in pages')
  assert.equal(all.isOwner, true)
  assert.equal(all.settings.theme, 'dark')
  assert.deepEqual(all.settings.vehicles, { truck: { mpg: 9 } })
  const byId = new Map(all.items.map((i) => [i.id, i]))
  assert.equal(byId.size, 450)
  for (const was of old.items) {
    const is = byId.get(was.id)
    for (const k of ['name', 'photo', 'qty', 'checked', 'position', 'section_id']) assert.equal(is[k], was[k], k)
    assert.deepEqual(is.attachments, was.attachments)
    assert.equal(Number(is.price), was.price)
    assert.equal(Number(is.weight_oz), was.weight_oz)
  }
  assert.equal(all.tables.trips[0].trip_date, '2026-07-04')
  assert.equal((await new Person().call('POST', '/api/move', { email: OLD.email, password: OLD.password })).status, 401, 'only once')
  owner = await signIn(OLD.email, OLD.password)
  assert.equal(owner.result.status, 200)
})

test('an invite works once, and the new person starts with their own things', async () => {
  const { token } = await owner.ok('POST', '/api/people', {})
  guest = new Person()
  assert.equal((await guest.call('POST', '/api/join', { token, email: OLD.email, password: 'password1' })).status, 409)
  assert.equal((await guest.call('POST', '/api/join', { token, email: 'guest@example.com', password: 'short' })).status, 400)
  await guest.ok('POST', '/api/join', { token, email: 'Guest@example.com', password: 'password1' })
  assert.equal((await new Person().call('POST', '/api/join', { token, email: 'other@example.com', password: 'password1' })).status, 403)
  const all = await guest.everything()
  assert.equal(all.isOwner, false)
  assert.equal(all.items.length, 0)
  assert.equal(all.tables.tags.length, 3)
  assert.equal((await db.query(`select token_hash from ${SCHEMA}.links where token_hash = $1`, [token])).rowCount, 0)
  const claims = await Promise.all([1, 2, 3].map(() => guest.ok('POST', '/api/seed', {})))
  assert.equal(claims.filter((c) => c.seed).length, 1, 'only one tab adds the starter lists')
})

test('a guest can’t touch the owner’s things or do the owner’s jobs', async () => {
  const mine = randomUUID()
  await guest.ok('POST', '/api/data', { upserts: { categories: [{ id: mine, name: 'Mine', user_id: OLD.id }] }, deletes: {} })
  assert.equal((await db.query(`select user_id from ${SCHEMA}.categories where id = $1`, [mine])).rows[0].user_id === OLD.id, false, 'the id sent along is ignored')
  assert.equal((await guest.call('POST', '/api/data', { upserts: { categories: [{ id: cat, name: 'Taken' }] } })).status, 409)
  assert.equal((await guest.call('POST', '/api/data', { upserts: { lists: [{ id: randomUUID(), name: 'x', category_id: cat }] } })).status, 400)
  await guest.ok('POST', '/api/data', { upserts: {}, deletes: { categories: [cat] } })
  assert.equal((await owner.everything()).tables.categories[0].name, 'Truck')
  assert.equal((await guest.call('GET', '/api/people')).status, 403)
  assert.equal((await guest.call('POST', '/api/people', {})).status, 403)
  assert.equal((await guest.call('DELETE', `/api/people?id=${OLD.id}`)).status, 403)
  assert.equal((await guest.call('POST', '/api/estimate', { kind: 'fuel' })).status, 403)
  assert.equal((await guest.call('POST', '/api/data', { settings: { zip: '11111', seeded: false, user_id: OLD.id } })).status, 200)
  assert.equal((await owner.everything()).settings.zip, '00000')
})

test('bad requests are refused and leave nothing half done', async () => {
  const a = randomUUID()
  for (const [body, status] of [
    ['{', 400], ['[]', 400], [{ upserts: { user: [{ id: a }] } }, 400], [{ upserts: { items: [{ id: 'x' }] } }, 400], [{ deletes: { categories: ["' or 1=1"] } }, 400],
    [{ upserts: { categories: [{ id: a, name: 'Half' }], lists: [{ id: randomUUID(), name: 'x', category_id: randomUUID() }] } }, 400],
    [{ upserts: { categories: [{ id: a, name: 'x'.repeat(4_300_000) }] } }, 413],
  ]) assert.equal((await owner.call('POST', '/api/data', body)).status, status, JSON.stringify(body).slice(0, 80))
  assert.equal((await db.query(`select 1 from ${SCHEMA}.categories where id = $1`, [a])).rowCount, 0)
  assert.equal((await owner.call('POST', '/api/data', {}, { origin: 'https://elsewhere.example' })).status, 403)
  assert.equal((await owner.call('POST', '/api/data', {}, { origin: '' })).status, 403)
  assert.equal((await owner.call('GET', '/api/data', undefined, { 'x-kitted-user': 'somebody-else' })).status, 401)
  assert.equal((await owner.call('GET', '/api/nothing')).status, 404)
  assert.equal((await fetch(`${BASE}/..%2f..%2fpackage.json`)).status, 404)
})

test('changing and resetting a password signs other devices out', async () => {
  await forgetTries()
  const second = await signIn('guest@example.com', 'password1')
  assert.equal((await guest.call('POST', '/api/auth/change-password', { currentPassword: 'wrong', newPassword: 'password2', revokeOtherSessions: true })).status, 400)
  await guest.ok('POST', '/api/auth/change-password', { currentPassword: 'password1', newPassword: 'password2', revokeOtherSessions: true })
  assert.equal((await second.call('GET', '/api/me')).status, 401)
  const me = await guest.ok('GET', '/api/me')
  const { token } = await owner.ok('POST', '/api/people', { user: me.id })
  assert.equal((await new Person().call('POST', '/api/join', { token, email: 'z@example.com', password: 'password1' })).status, 403, 'a reset link is no invite')
  const back = new Person()
  await back.ok('POST', '/api/reset', { token, password: 'password3' })
  assert.equal((await guest.call('GET', '/api/me')).status, 401)
  assert.equal((await signIn('guest@example.com', 'password2')).result.status, 401)
  guest = back
})

test('guessing passwords is slowed down', async () => {
  await forgetTries()
  let last
  for (let i = 0; i < 10; i++) last = (await signIn(OLD.email, 'guess')).result.status
  assert.equal(last, 429)
  await forgetTries()
})

test('a restart keeps everyone signed in', async () => {
  await stop()
  await start()
  await guest.ok('GET', '/api/me')
})

test('signing out, deleting, and being removed', async () => {
  await guest.ok('POST', '/api/auth/sign-out', {})
  assert.equal((await guest.call('GET', '/api/data')).status, 401)
  const { people } = await owner.ok('GET', '/api/people')
  assert.deepEqual(people.map((p) => p.email), [OLD.email, 'guest@example.com'])
  assert.equal((await owner.call('DELETE', `/api/people?id=${OLD.id}`)).status, 400)
  await owner.ok('DELETE', `/api/people?id=${people[1].id}`)
  assert.equal((await db.query(`select 1 from ${SCHEMA}.tags where user_id = $1`, [people[1].id])).rowCount, 0)
  await owner.ok('DELETE', '/api/me')
  assert.equal((await db.query(`select 1 from ${SCHEMA}.items`)).rowCount, 0)
})

test('a fresh home install starts with the setup code from its log', async () => {
  await stop()
  log = ''
  await db.query(`drop schema ${SCHEMA} cascade`)
  await start()
  const code = /setup code: (\S+)/.exec(log)[1]
  const p = new Person()
  await p.ok('POST', '/api/setup', { code, email: 'first@example.com', password: 'password1' })
  assert.equal((await p.everything()).isOwner, true)
  assert.equal((await new Person().call('POST', '/api/setup', { code, email: 'second@example.com', password: 'password1' })).status, 403)
})
