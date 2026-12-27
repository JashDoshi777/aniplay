import { test } from 'node:test'
import assert from 'node:assert/strict'
import { merge } from '../src/lib/merge.ts'

const profile = { name: '', avatar: '', banner: '', bio: '', genres: [], at: 0 }
const data = (x = {}) => ({ history: {}, watched: {}, list: [], removed: {}, profile, ...x })

test('newest progress wins and watched never goes backwards', () => {
  const out = merge(data({ history: { 1: { at: 5, ep: 2 } }, watched: { '1:1': 0.9 } }), data({ history: { 1: { at: 9, ep: 3 } }, watched: { '1:1': 0.2 } }))
  assert.equal(out.history[1].ep, 3)
  assert.equal(out.watched['1:1'], 0.9)
})
test('a removal is not undone by an older copy', () => {
  const out = merge(data({ removed: { 'l:1': 10, 'h:1': 10 } }), data({ list: [{ id: 1, addedAt: 5 }], history: { 1: { at: 5 } } }))
  assert.deepEqual(out.list, [])
  assert.deepEqual(out.history, {})
})
