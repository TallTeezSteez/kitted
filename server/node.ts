// Kitted at home: one small server for the page and the API. `docker compose up -d` runs it.
import { createServer, type IncomingMessage } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize, resolve, sep } from 'node:path'
import { handle } from './app.js'
import { prepare } from './db.js'
import { IP_HEADER } from './http.js'
import { makeSetupCode } from './people.js'

const PORT = Number(process.env.PORT || 8787)
const APP_URL = process.env.APP_URL?.replace(/\/+$/, '') || undefined // set this behind a proxy with https, like https://kitted.example.com
const PAGES = resolve(process.env.PAGES || 'dist')
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.json': 'application/json', '.ico': 'image/x-icon',
}
const LIMIT = 5_000_000

async function body(req: IncomingMessage): Promise<Buffer | null> {
  const parts: Buffer[] = []
  let size = 0
  for await (const part of req) {
    size += part.length
    if (size > LIMIT) return null
    parts.push(part)
  }
  return Buffer.concat(parts)
}

async function page(path: string): Promise<{ file: Buffer; name: string } | null> {
  const wanted = normalize(join(PAGES, decodeURIComponent(path)))
  if (wanted !== PAGES && !wanted.startsWith(PAGES + sep)) return null
  for (const name of extname(wanted) ? [wanted] : [join(PAGES, 'index.html')]) {
    const file = await readFile(name).catch(() => null)
    if (file) return { file, name }
  }
  return null
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? '/', APP_URL ?? `http://${req.headers.host ?? 'localhost'}`)
    if (url.pathname.startsWith('/api/')) {
      const headers = new Headers()
      for (const [k, v] of Object.entries(req.headers)) if (v && k !== IP_HEADER) headers.set(k, Array.isArray(v) ? v.join(', ') : v)
      headers.set(IP_HEADER, req.socket.remoteAddress ?? 'unknown')
      const has = req.method !== 'GET' && req.method !== 'HEAD'
      const data = has ? await body(req) : undefined
      if (data === null) return void res.writeHead(413).end()
      const out = await handle(new Request(url, { method: req.method, headers, body: data?.length ? new Uint8Array(data) : undefined }))
      out.headers.forEach((v, k) => k !== 'set-cookie' && res.setHeader(k, v))
      const cookies = out.headers.getSetCookie()
      if (cookies.length) res.setHeader('set-cookie', cookies)
      return void res.writeHead(out.status).end(Buffer.from(await out.arrayBuffer()))
    }
    const found = await page(url.pathname)
    if (!found) return void res.writeHead(404).end('Not found')
    res.writeHead(200, {
      'content-type': TYPES[extname(found.name)] ?? 'application/octet-stream',
      'cache-control': url.pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
      'x-content-type-options': 'nosniff',
    }).end(found.file)
  } catch (e) {
    console.error(req.method, req.url, (e as Error).message)
    if (!res.headersSent) res.writeHead(400)
    res.end()
  }
})

await prepare()
const code = await makeSetupCode()
if (code) console.log(`\nMake the first account at ${APP_URL ?? `http://localhost:${PORT}`} with this setup code: ${code}\n`)
server.listen(PORT, () => console.log(`Kitted runs on port ${PORT}`))
