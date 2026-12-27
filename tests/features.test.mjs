import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { merge } from '../src/lib/merge.ts'
import { toEntry } from '../src/lib/search.ts'
import { recommend } from '../src/lib/recommend.ts'

const profile = { name: '', avatar: '', banner: '', bio: '', genres: [], at: 0 }
const data = (x = {}) => ({ history: {}, watched: {}, list: [], removed: {}, marks: {}, profile, ...x })

test('"not watched" survives a stale copy, and watching again counts', () => {
  const stale = data({ watched: { '1:1': 1 } })
  const unmarked = data({ marks: { '1:1': -100 } })
  assert.equal(merge(unmarked, stale).watched['1:1'], undefined)
  assert.equal(merge(stale, unmarked).watched['1:1'], undefined)
  const rewatched = data({ marks: { '1:1': -100 }, watched: { '1:1': 0.95 } })
  assert.equal(merge(unmarked, rewatched).watched['1:1'], 0.95)
})
test('the newer mark and the newer list status win', () => {
  const a = data({ marks: { '1:1': 50 }, list: [{ id: 1, addedAt: 1, updatedAt: 90, status: 'completed' }] })
  const b = data({ marks: { '1:1': -70 }, list: [{ id: 1, addedAt: 1, updatedAt: 40, status: 'watching' }] })
  for (const out of [merge(a, b), merge(b, a)]) {
    assert.equal(out.marks['1:1'], -70)
    assert.equal(out.list[0].status, 'completed')
  }
})

const index = JSON.parse(readFileSync(new URL('../public/search-index.json', import.meta.url))).map(toEntry)
const none = { favourites: [], liked: [], dropped: [], seen: [] }
test('recommendations follow taste and skip what you have seen', () => {
  assert.deepEqual(recommend(index, none).picks, [])
  const out = recommend(index, { ...none, favourites: ['Sports'] })
  assert.ok(out.picks.length >= 10)
  assert.ok(out.picks.every((e) => e.genres.includes('Sports')))
  const first = out.picks[0].id
  assert.ok(!recommend(index, { ...none, favourites: ['Sports'], seen: [first] }).picks.some((e) => e.id === first))
})
