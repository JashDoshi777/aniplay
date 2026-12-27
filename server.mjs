// Production server: `npm run build && npm start`. No dependencies.
// Its cache headers are what a CDN placed in front of it will obey.
import { createHash } from 'node:crypto'
import { createServer } from 'node:http'
import { readdir, readFile } from 'node:fs/promises'
import { extname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { brotliCompressSync, gzipSync, constants } from 'node:zlib'
import { availability } from './server/availability.mjs'

const root = fileURLToPath(new URL('./dist', import.meta.url))
const port = Number(process.env.PORT) || 8080

const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
}

const cacheFor = (path) => {
  if (path.startsWith('/assets/')) return 'public, max-age=31536000, immutable' // names change with content
  if (path === '/index.html' || path === '/sw.js') return 'no-cache'            // always revalidate
  if (path === '/search-index.json') return 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800'
  return 'public, max-age=86400, stale-while-revalidate=604800'
}

const security = {
  'Content-Security-Policy': [
    "default-src 'self'",
    "script-src 'self' https://apis.google.com",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: https:",
    "connect-src 'self' https://graphql.anilist.co https://*.googleapis.com",
    'frame-src https://zokoanime.video https://*.firebaseapp.com https://www.youtube-nocookie.com',
    "object-src 'none'", "base-uri 'self'", "frame-ancestors 'none'",
  ].join('; '),
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Strict-Transport-Security': 'max-age=31536000',
  'Cross-Origin-Opener-Policy': 'same-origin-allow-popups', // Google sign-in popup
}

// The whole build is small, so keep it in memory, compressed once.
const files = new Map()
for (const entry of await readdir(root, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile()) continue
  const full = join(entry.parentPath, entry.name)
  const path = '/' + relative(root, full).split(sep).join('/')
  const body = await readFile(full)
  const compress = body.length > 1024 && /\.(html|js|css|json|webmanifest|svg)$/.test(path)
  files.set(path, {
    body,
    br: compress ? brotliCompressSync(body, { params: { [constants.BROTLI_PARAM_QUALITY]: 10 } }) : null,
    gzip: compress ? gzipSync(body, { level: 9 }) : null,
    etag: createHash('sha1').update(body).digest('base64url'),
    type: types[extname(path)] ?? 'application/octet-stream',
  })
}
if (!files.has('/index.html')) throw new Error('No build found. Run `npm run build` first.')

// A small guard so one visitor can't use this server to hammer the video provider.
const hits = new Map()
setInterval(() => hits.clear(), 60_000).unref()
const limited = (req) => {
  // Set TRUST_PROXY to the number of proxies in front (1 for a load balancer, 2 with a CDN too).
  const hops = Number(process.env.TRUST_PROXY) || 0
  const chain = String(req.headers['x-forwarded-for'] ?? '').split(',').map((x) => x.trim()).filter(Boolean)
  const who = (hops && chain.at(-hops)) || req.socket.remoteAddress
  hits.set(who, (hits.get(who) ?? 0) + 1)
  return hits.get(who) > 180
}

const server = createServer((req, res) => {
  for (const [k, v] of Object.entries(security)) res.setHeader(k, v)
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405, { Allow: 'GET, HEAD' }).end()
  const [path] = (req.url ?? '/').split('?')

  if (path === '/healthz') return res.writeHead(200, { 'Cache-Control': 'no-store' }).end('ok')
  if (path === '/api/available') {
    if (limited(req)) return res.writeHead(429, { 'Retry-After': '60' }).end()
    return void availability(req, res)
  }

  let name = path
  if (!files.has(name)) {
    // A missing file is a real 404; anything else is a page inside the app.
    if (name.startsWith('/assets/') || name.startsWith('/api/') || extname(name)) {
      return res.writeHead(404, { 'Cache-Control': 'no-store' }).end('Not found')
    }
    name = '/index.html'
  }
  const file = files.get(name)
  const accepts = String(req.headers['accept-encoding'] ?? '')
  const encoding = file.br && /\bbr\b/.test(accepts) ? 'br' : file.gzip && /\bgzip\b/.test(accepts) ? 'gzip' : null
  const etag = `"${file.etag}${encoding ? '-' + encoding : ''}"`

  res.setHeader('Cache-Control', cacheFor(name))
  res.setHeader('ETag', etag)
  res.setHeader('Vary', 'Accept-Encoding')
  if (req.headers['if-none-match']?.includes(etag)) return res.writeHead(304).end()
  const body = encoding ? file[encoding] : file.body
  if (encoding) res.setHeader('Content-Encoding', encoding)
  res.writeHead(200, { 'Content-Type': file.type, 'Content-Length': body.length })
  res.end(req.method === 'HEAD' ? undefined : body)
})

server.listen(port, () => console.log(`Aniplay on http://localhost:${port}`))
process.on('SIGTERM', () => server.close(() => process.exit(0)))
