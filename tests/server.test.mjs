import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { readdirSync } from 'node:fs'

const port = 8917, base = `http://localhost:${port}`
let child
before(async () => {
  child = spawn(process.execPath, ['server.mjs'], { env: { ...process.env, PORT: String(port) } })
  await new Promise((ok, fail) => { child.stdout.once('data', ok); child.once('exit', () => fail(new Error('server exited; run npm run build'))) })
})
after(() => child.kill())

test('hashed files are cached forever and compressed', async () => {
  const js = readdirSync('dist/assets').find((f) => f.endsWith('.js') && f.startsWith('index-'))
  const r = await fetch(`${base}/assets/${js}`, { headers: { 'Accept-Encoding': 'br' } })
  assert.match(r.headers.get('cache-control'), /immutable/)
  assert.equal(r.headers.get('content-encoding'), 'br')
})
test('pages revalidate, and unchanged ones answer 304', async () => {
  const r = await fetch(`${base}/anime/21358`)
  assert.equal(r.status, 200)
  assert.equal(r.headers.get('cache-control'), 'no-cache')
  assert.match(r.headers.get('content-security-policy'), /zokoanime/)
  const again = await fetch(`${base}/anime/21358`, { headers: { 'If-None-Match': r.headers.get('etag') } })
  assert.equal(again.status, 304)
})
test('bad requests are refused', async () => {
  assert.equal((await fetch(`${base}/assets/gone.js`)).status, 404)
  assert.equal((await fetch(`${base}/api/available?mal=../x&ep=1&track=sub`)).status, 400)
  assert.equal((await fetch(`${base}/`, { method: 'POST' })).status, 405)
  assert.equal((await fetch(`${base}/..%2f..%2fpackage.json`)).status, 404)
  assert.equal((await fetch(`${base}/healthz`)).status, 200)
})
