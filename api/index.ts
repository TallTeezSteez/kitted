// Vercel's door to server/app.ts. vercel.json sends every /api/ address here.
import { handle } from '../server/app.js'
import { IP_HEADER } from '../server/http.js'

export const config = { maxDuration: 60 }

function door(req: Request): Promise<Response> {
  const headers = new Headers(req.headers)
  headers.delete(IP_HEADER)
  const ip = req.headers.get('x-real-ip') // set by Vercel itself, never by the visitor
  if (ip) headers.set(IP_HEADER, ip)
  return handle(new Request(req, { headers }))
}

export { door as GET, door as POST, door as DELETE }
