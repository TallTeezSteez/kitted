// Network helpers: OpenWeatherMap forecasts, route distance lookup, and the
// server-side AI/search estimate endpoint (/api/estimate) used as a fallback.
// Location always comes from the caller (the user's saved zip or what they typed) — never a default.

import { supabase } from './supabase'

export interface DayForecast {
  date: string
  hi: number
  lo: number
  pop: number
  rain: boolean
  snow: boolean
  desc: string
}

export interface Forecast {
  source: 'owm' | 'estimate'
  place?: string
  days: DayForecast[]
  note?: string
}

export async function estimate<T>(kind: 'fuel' | 'weather' | 'grocery', payload: Record<string, unknown>): Promise<T> {
  const token = (await supabase?.auth.getSession())?.data.session?.access_token
  const res = await fetch('/api/estimate', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ kind, ...payload }),
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error ?? `Estimate unavailable (${res.status})`)
  return body as T
}

async function owm(zip: string, key: string): Promise<Forecast> {
  const url = `https://api.openweathermap.org/data/2.5/forecast?zip=${encodeURIComponent(zip)},us&units=imperial&appid=${encodeURIComponent(key)}`
  const res = await fetch(url)
  if (res.status === 401) throw new Error('OpenWeatherMap rejected the API key (new keys can take up to 2 hours to activate).')
  if (!res.ok) throw new Error(`OpenWeatherMap error ${res.status}`)
  const data = (await res.json()) as {
    city?: { name?: string }
    list: { dt_txt: string; main: { temp_min: number; temp_max: number }; pop?: number; rain?: object; snow?: object; weather: { main: string; description: string }[] }[]
  }
  const byDay = new Map<string, DayForecast & { descs: Record<string, number> }>()
  for (const e of data.list) {
    const date = e.dt_txt.slice(0, 10)
    const d = byDay.get(date) ?? { date, hi: -Infinity, lo: Infinity, pop: 0, rain: false, snow: false, desc: '', descs: {} }
    d.hi = Math.max(d.hi, e.main.temp_max)
    d.lo = Math.min(d.lo, e.main.temp_min)
    d.pop = Math.max(d.pop, e.pop ?? 0)
    if (e.rain) d.rain = true
    if (e.snow) d.snow = true
    const w = e.weather[0]?.description ?? ''
    d.descs[w] = (d.descs[w] ?? 0) + 1
    byDay.set(date, d)
  }
  const days = [...byDay.values()].map(({ descs, ...d }) => ({
    ...d,
    hi: Math.round(d.hi),
    lo: Math.round(d.lo),
    desc: Object.entries(descs).sort((a, b) => b[1] - a[1])[0]?.[0] ?? '',
  }))
  return { source: 'owm', place: data.city?.name, days }
}

export async function getForecast(zip: string, owmKey: string | null, days: number): Promise<Forecast> {
  if (owmKey) return owm(zip, owmKey)
  const r = await estimate<{ place?: string; days: DayForecast[]; note?: string }>('weather', { zip, days })
  return { source: 'estimate', ...r }
}

export async function checkOwmKey(key: string): Promise<boolean> {
  // key check only — a null-island coordinate, never a real default location
  const res = await fetch(`https://api.openweathermap.org/data/2.5/weather?lat=0&lon=0&appid=${encodeURIComponent(key)}`)
  return res.ok
}

/** One-way driving distance in miles between two free-text places (OpenStreetMap + OSRM). */
export async function routeMiles(from: string, to: string): Promise<{ miles: number; fromName: string; toName: string }> {
  const geo = async (q: string) => {
    const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=us,ca&q=${encodeURIComponent(q)}`, {
      headers: { 'Accept-Language': 'en' },
    })
    const [hit] = (await res.json()) as { lat: string; lon: string; display_name: string }[]
    if (!hit) throw new Error(`Couldn’t find “${q}”`)
    return hit
  }
  const [a, b] = await Promise.all([geo(from), geo(to)])
  const res = await fetch(`https://router.project-osrm.org/route/v1/driving/${a.lon},${a.lat};${b.lon},${b.lat}?overview=false`)
  const data = (await res.json()) as { routes?: { distance: number }[] }
  const m = data.routes?.[0]?.distance
  if (!m) throw new Error('No driving route found')
  const short = (s: string) => s.split(',').slice(0, 2).join(',')
  return { miles: Math.round(m / 1609.34), fromName: short(a.display_name), toName: short(b.display_name) }
}
