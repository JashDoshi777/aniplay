/** Asks Zokoanime whether an episode has a player page. The browser can't check this
 *  itself (no CORS, and "not found" is HTTP 200). Used by Vite and by server.mjs. */
const LIMIT = 5000
const cache = new Map()
const running = new Map()

async function lookup(key) {
  const r = await fetch(`https://zokoanime.video/stream/mal/${key}`, { signal: AbortSignal.timeout(8000) })
  if (!r.ok && r.status !== 404) throw new Error(String(r.status))
  const value = (await r.text()).includes('window.__P')
  cache.delete(key)
  cache.set(key, { value, until: Date.now() + (value ? 3600_000 : 300_000) })
  if (cache.size > LIMIT) cache.delete(cache.keys().next().value)
  return value
}

export async function availability(req, res) {
  const q = new URL(req.url ?? '', 'http://local').searchParams
  const mal = q.get('mal') ?? '', ep = q.get('ep') ?? '', track = q.get('track') ?? ''
  res.setHeader('Content-Type', 'application/json')
  res.setHeader('Cache-Control', 'no-store')
  if (!/^\d{1,7}$/.test(mal) || !/^\d{1,5}$/.test(ep) || !/^(sub|hsub|dub)$/.test(track)) {
    res.statusCode = 400
    return res.end('{"error":"bad request"}')
  }
  const key = `${mal}/${ep}/${track}`
  try {
    const hit = cache.get(key)
    let value = hit && hit.until > Date.now() ? hit.value : undefined
    if (value === undefined) {
      // Many viewers asking at once still cause only one request to the provider.
      if (!running.has(key)) running.set(key, lookup(key).finally(() => running.delete(key)))
      value = await running.get(key)
    }
    res.setHeader('Cache-Control', value ? 'public, max-age=300, s-maxage=3600' : 'public, max-age=60, s-maxage=300')
    res.end(JSON.stringify({ available: value }))
  } catch {
    res.end('{"available":null}') // unknown: let the player try
  }
}
