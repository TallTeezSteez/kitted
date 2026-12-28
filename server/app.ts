// The whole back end, as one function from a web Request to a Response. Vercel calls it from api/index.ts, a home server from
// server/node.ts. Nothing in here needs either of them.
import { betterAuth } from 'better-auth'
import { claimSeed, read, write } from './data.js'
import { allowed, hasDatabase, pool, prepare } from './db.js'
import { estimate } from './estimate.js'
import { IP_HEADER, json, Problem, readJson } from './http.js'
import { canMove, move } from './move.js'
import { hasOwner, isOwner, join, makeLink, people, removePerson, reset, setup, setupCode } from './people.js'

const DAY = 60 * 60 * 24

function makeAuth(origin: string, secret: string) {
  return betterAuth({
    appName: 'Kitted',
    baseURL: origin,
    basePath: '/api/auth',
    trustedOrigins: [origin],
    secret,
    database: pool,
    telemetry: { enabled: false },
    // accounts are made in people.ts, never through the public sign-up address
    emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: 8 },
    session: { expiresIn: 90 * DAY, updateAge: DAY },
    rateLimit: { enabled: true, storage: 'database', window: 60, max: 120, customRules: { '/sign-in/email': { window: 60, max: 8 }, '/change-password': { window: 60, max: 5 } } },
    advanced: { ipAddress: { ipAddressHeaders: [IP_HEADER] } },
  })
}
type Auth = ReturnType<typeof makeAuth>
const auths = new Map<string, Auth>()

async function authFor(origin: string): Promise<Auth> {
  const secret = await prepare()
  let auth = auths.get(origin)
  if (!auth) {
    if (auths.size > 20) auths.clear()
    auths.set(origin, (auth = makeAuth(origin, secret)))
    console.log(`Kitted answers at ${origin}`) // must be the address in the browser, or every change is refused
  }
  return auth
}

/** Only what the app uses. Better Auth has many more addresses, and an address that isn't open can't be misused. */
const AUTH_PATHS = new Set(['/api/auth/sign-in/email', '/api/auth/sign-out', '/api/auth/change-password'])

export async function handle(req: Request): Promise<Response> {
  const url = new URL(req.url)
  const path = url.pathname.replace(/\/+$/, '')
  try {
    if (!hasDatabase) throw new Problem(503, 'This Kitted has no database yet (DATABASE_URL is missing).')
    // another website can't make a signed-in browser change things here
    if (req.method !== 'GET' && req.headers.get('origin') !== url.origin) throw new Problem(403, 'Wrong origin')
    const auth = await authFor(url.origin)
    if (path.startsWith('/api/auth/')) return AUTH_PATHS.has(path) && req.method === 'POST' ? await auth.handler(req) : json({ error: 'Not found' }, 404)
    return await route(req, url, `${req.method} ${path}`, auth)
  } catch (e) {
    if (e instanceof Problem) return json({ error: e.message }, e.status)
    const code = (e as { code?: string }).code
    console.error(`${req.method} ${path}:`, code ?? '', (e as Error).message)
    // 22 and 23 are the database refusing the values themselves
    if (typeof code === 'string' && /^2[23]/.test(code)) return json({ error: 'The database refused one of those changes' }, 400)
    return json({ error: 'Something went wrong on the server. Try again in a minute.' }, 500)
  }
}

async function route(req: Request, url: URL, what: string, auth: Auth): Promise<Response> {
  const ip = req.headers.get(IP_HEADER) ?? 'unknown'
  /** Signs someone in who just proved who they are, and passes on the cookies. */
  const enter = async (email: string, password: unknown, more: object = {}) => {
    const res = await auth.api.signInEmail({ body: { email, password: String(password) }, headers: req.headers, asResponse: true })
    if (!res.ok) throw new Problem(500, 'Your account is ready. Sign in with it now.')
    const out = json({ ok: true, ...more })
    for (const c of res.headers.getSetCookie()) out.headers.append('set-cookie', c)
    return out
  }
  const slow = async (name: string, max: number) => {
    if (!(await allowed(`${name}:${ip}`, max, 900))) throw new Problem(429, 'Too many tries. Wait 15 minutes.')
  }

  switch (what) {
    case 'GET /api/config':
      return json({ needsSetup: !(await hasOwner()), canMove, canSetup: !!(await setupCode()) })
    case 'POST /api/join': {
      await slow('join', 20)
      const body = await readJson(req)
      return enter(await join(body), body.password)
    }
    case 'POST /api/reset': {
      await slow('reset', 20)
      const body = await readJson(req)
      return enter(await reset(body), body.password)
    }
    case 'POST /api/setup': {
      await slow('setup', 10)
      const body = await readJson(req)
      return enter(await setup(body), body.password)
    }
    case 'POST /api/move': {
      await slow('move', 10)
      const body = await readJson(req)
      const { email, moved } = await move(body)
      return enter(email, body.password, { moved })
    }
  }

  const session = await auth.api.getSession({ headers: req.headers })
  if (!session) throw new Problem(401, 'Sign in first')
  const me = session.user.id
  // two tabs, two people: the one that didn't notice must not write its rows into the other's account
  const thinks = req.headers.get('x-kitted-user')
  if (thinks && thinks !== me) throw new Problem(401, 'Someone else signed in. Sign in again.')
  const owner = async () => {
    if (!(await isOwner(me))) throw new Problem(403, 'Only the owner can do that')
  }

  switch (what) {
    case 'GET /api/me':
      return json({ id: me, email: session.user.email })
    case 'GET /api/data':
      return json(await read(me, url.searchParams.get('after')))
    case 'POST /api/data':
      await write(me, await readJson(req))
      return json({ ok: true })
    case 'POST /api/seed':
      return json({ seed: await claimSeed(me) })
    case 'POST /api/estimate':
      if (!(await isOwner(me))) throw new Problem(403, 'Automatic lookups aren’t turned on for this account. Enter the value by hand.')
      return estimate(await readJson(req))
    case 'DELETE /api/me':
      await removePerson(me)
      return json({ ok: true })
    case 'GET /api/people':
      await owner()
      return json({ people: await people() })
    case 'POST /api/people': {
      await owner()
      const body = await readJson(req)
      return json({ token: body.user ? await makeLink('reset', String(body.user)) : await makeLink('invite') })
    }
    case 'DELETE /api/people': {
      await owner()
      const user = url.searchParams.get('id') ?? ''
      if (user === me) throw new Problem(400, 'That’s you. Use “Delete account” instead.')
      await removePerson(user)
      return json({ ok: true })
    }
  }
  return json({ error: 'Not found' }, 404)
}
