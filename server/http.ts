export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })

/** An answer for the person using the app. Anything else that goes wrong is logged and shown as a plain "try again". */
export class Problem extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

/** The header our own entry points fill in. A value the caller sent is always thrown away. */
export const IP_HEADER = 'x-kitted-ip'
const MAX_BODY = 4_200_000

export async function readJson(req: Request): Promise<Record<string, unknown>> {
  if (!req.headers.get('content-type')?.startsWith('application/json')) throw new Problem(415, 'Send JSON')
  const text = await req.text()
  if (text.length > MAX_BODY) throw new Problem(413, 'Too much in one go')
  try {
    const body = JSON.parse(text)
    if (body && typeof body === 'object' && !Array.isArray(body)) return body
  } catch { /* falls through */ }
  throw new Problem(400, 'That isn’t valid JSON')
}
