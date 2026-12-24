// POST /api/estimate — search-backed estimates used when no live data source is configured:
//   { kind: 'fuel', fuel: 'diesel' | 'gas', zip: string | null }   → { price, location, source }
//   { kind: 'weather', zip: string, days: number }                  → { place, days: DayForecast[], note }
//   { kind: 'grocery', zip: string | null, items: string[] }         → { prices: { name, price }[] }
// Requires a signed-in Supabase user (bearer token) who is in app_owners, and ANTHROPIC_API_KEY on the server.
// Location comes only from the request (the user's saved zip) — there is no default.

import Anthropic from '@anthropic-ai/sdk'
import { createClient } from '@supabase/supabase-js'

export const config = { maxDuration: 60 }

const SUPABASE_URL = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY ?? process.env.VITE_SUPABASE_ANON_KEY

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })

const ZIP = /^\d{5}$/

function buildPrompt(body: Record<string, unknown>): { prompt: string; validate: (v: unknown) => boolean } | null {
  const zip = typeof body.zip === 'string' && ZIP.test(body.zip) ? body.zip : null
  const where = zip ? `near US zip code ${zip}` : 'as a US national average'
  const today = new Date().toISOString().slice(0, 10)

  if (body.kind === 'fuel') {
    const fuel = body.fuel === 'diesel' ? 'diesel' : 'regular unleaded gasoline'
    return {
      prompt: `Today is ${today}. Search the web for the current retail price of ${fuel} ${where}. ` +
        'Reply with only a JSON object, no prose: {"price": <USD per gallon as a number>, "location": <short place name or "US average">, "source": <site name>}.',
      validate: (v) => typeof (v as { price?: unknown }).price === 'number' && (v as { price: number }).price > 0 && (v as { price: number }).price < 20,
    }
  }
  if (body.kind === 'weather') {
    if (!zip) return null
    const days = Math.min(7, Math.max(1, Number(body.days) || 5))
    return {
      prompt: `Today is ${today}. Search the web for the weather forecast for US zip code ${zip} for the next ${days} days starting today. ` +
        'Reply with only a JSON object, no prose: {"place": <town, state>, "note": <one short sentence on anything notable>, "days": [{"date": "YYYY-MM-DD", "hi": <°F integer>, "lo": <°F integer>, "pop": <chance of precipitation 0..1>, "rain": <bool>, "snow": <bool>, "desc": <2-4 words>}]}.',
      validate: (v) => Array.isArray((v as { days?: unknown }).days),
    }
  }
  if (body.kind === 'grocery') {
    const items = Array.isArray(body.items) ? body.items.filter((i): i is string => typeof i === 'string').slice(0, 40) : []
    if (!items.length) return null
    return {
      prompt: `Today is ${today}. Estimate typical current US grocery/big-box retail prices ${where} for each item below (one unit or a typical package). ` +
        'Search the web if useful. Reply with only a JSON object, no prose: {"prices": [{"name": <item exactly as given>, "price": <USD number>}]}.\n\nItems:\n' +
        items.map((i) => `- ${i}`).join('\n'),
      validate: (v) => Array.isArray((v as { prices?: unknown }).prices),
    }
  }
  return null
}

function extractJson(text: string): unknown {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start < 0 || end <= start) throw new Error('no JSON in response')
  return JSON.parse(text.slice(start, end + 1))
}

export async function POST(request: Request): Promise<Response> {
  if (!process.env.ANTHROPIC_API_KEY) return json({ error: 'Estimates aren’t configured on this server yet — enter the value by hand.' }, 503)
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return json({ error: 'Server misconfigured' }, 500)

  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
  if (!token) return json({ error: 'Sign in to use estimates' }, 401)
  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false },
    global: { headers: { authorization: `Bearer ${token}` } },
  })
  const { data: user, error: authErr } = await supabase.auth.getUser(token)
  if (authErr || !user.user) return json({ error: 'Sign in to use estimates' }, 401)

  // These lookups spend the owner's own API credit, so only accounts in app_owners may use them (RLS shows a person only their own row).
  const { data: owner } = await supabase.from('app_owners').select('user_id').eq('user_id', user.user.id).maybeSingle()
  if (!owner) return json({ error: 'Automatic lookups aren’t turned on for this account. Enter the value by hand.' }, 403)

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const built = buildPrompt(body)
  if (!built) return json({ error: 'Bad request' }, 400)

  const client = new Anthropic()
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: 'user', content: built.prompt }]
  try {
    let response: Anthropic.Beta.BetaMessage | undefined
    // web search can pause a long turn; resume it a couple of times
    for (let i = 0; i < 3; i++) {
      response = await client.beta.messages.create({
        model: 'claude-opus-5',
        max_tokens: 4000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: { effort: 'low' },
        tools: [{ type: 'web_search_20260209', name: 'web_search', max_uses: 3 }],
        messages,
      })
      if (response.stop_reason !== 'pause_turn') break
      messages.push({ role: 'assistant', content: response.content })
    }
    if (!response || response.stop_reason === 'refusal') return json({ error: 'No estimate available' }, 502)
    const text = response.content
      .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text')
      .map((b) => b.text)
      .join('')
    const value = extractJson(text)
    if (!built.validate(value)) return json({ error: 'No estimate available' }, 502)
    return json(value)
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) return json({ error: 'Too many requests — try again in a minute' }, 429)
    if (err instanceof Anthropic.APIError) return json({ error: `Estimate service error (${err.status})` }, 502)
    return json({ error: 'Couldn’t read an estimate — enter it by hand' }, 502)
  }
}
