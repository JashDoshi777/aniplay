import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { DEFAULTS, parseConfig, visible, allowed } from '../src/lib/siteConfig.ts'

test('bad or missing settings fall back to defaults', () => {
  assert.deepEqual(parseConfig(undefined), DEFAULTS)
  assert.deepEqual(parseConfig({ features: 'no', blocked: [{ id: -1 }, null], noAd: 'maybe' }), DEFAULTS)
})

test('announcement links cannot run scripts or leave for another protocol', () => {
  const link = (l) => parseConfig({ announcement: { link: l } }).announcement.link
  for (const bad of ['javascript:alert(1)', 'data:text/html,x', '//evil.example', 'http://plain.example']) assert.equal(link(bad), '')
  assert.equal(link('/browse'), '/browse')
  assert.equal(link('https://example.com'), 'https://example.com')
})

test('hidden and adult titles are removed however they are nested', () => {
  const cfg = parseConfig({ blocked: [{ id: 2, title: 'B' }], features: { adult: false } })
  const m = (id, isAdult = false) => ({ id, isAdult, title: { romaji: 'x' } })
  const data = { Page: { media: [m(1), m(2), m(3, true)], airingSchedules: [{ episode: 1, media: m(2) }] }, nodes: [{ mediaRecommendation: m(2) }], characters: [{ id: 2, name: { full: 'kept' } }] }
  const out = visible(cfg, data)
  assert.deepEqual(out.Page.media.map((x) => x.id), [1])
  assert.equal(out.Page.airingSchedules.length + out.nodes.length, 0)
  assert.equal(out.characters.length, 1)
  assert.equal(data.Page.media.length, 3, 'the cached copy is left alone')
  assert.equal(allowed(cfg, 3, true), false)
})

test('Vercel sends the same security policy as our own server', async () => {
  const vercel = JSON.parse(await readFile(new URL('../vercel.json', import.meta.url)))
  const csp = vercel.headers[0].headers.find((h) => h.key === 'Content-Security-Policy').value
  const server = await readFile(new URL('../server.mjs', import.meta.url), 'utf8')
  for (const rule of csp.split('; ')) assert.ok(server.includes(rule), rule)
})

test('Vercel serves app pages but not missing files or the API', async () => {
  const { rewrites } = JSON.parse(await readFile(new URL('../vercel.json', import.meta.url)))
  const rule = new RegExp(`^${rewrites[0].source}$`)
  for (const page of ['/anime/154587', '/watch/1/2', '/admin/settings', '/']) assert.ok(rule.test(page), page)
  for (const other of ['/api/available', '/assets/a.js', '/sw.js', '/search-index.json']) assert.ok(!rule.test(other), other)
})
