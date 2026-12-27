import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { search, toEntry } from '../src/lib/search.ts'

const index = JSON.parse(readFileSync(new URL('../public/search-index.json', import.meta.url))).map(toEntry)
const top = (q, n = 5) => search(index, q, n).map((e) => e.title)
const finds = (q, title, n = 5) => assert.ok(top(q, n).some((t) => t.includes(title)), `"${q}" -> ${top(q, n).join(' | ')}`)

test('partial words match from the first letters', () => {
  finds('fri', 'Frieren')
  finds('frier', 'Frieren')
  finds('dem', 'Demon Slayer')
  finds('one p', 'ONE PIECE')
  finds('n', 'Naruto', 10)
})
test('every prefix of a title keeps finding it', () => {
  for (const [name, expect] of [['attack on titan', 'Attack on Titan'], ['jujutsu kaisen', 'JUJUTSU KAISEN'], ['death note', 'Death Note']])
    for (let i = 3; i <= name.length; i++) finds(name.slice(0, i), expect, 8)
})
test('romaji, abbreviations, word order and typos', () => {
  finds('shingeki', 'Attack on Titan')
  finds('jjk', 'JUJUTSU KAISEN')
  finds('aot', 'Attack on Titan')
  finds('titan attack', 'Attack on Titan')
  finds('naurto', 'Naruto')
  finds('demon slyer', 'Demon Slayer')
  finds('reZero', 'Re:ZERO')
})
test('empty and nonsense input', () => {
  assert.deepEqual(search(index, '   '), [])
  assert.deepEqual(search(index, '!!!'), [])
  assert.deepEqual(search(index, 'qzxqzxqzx'), [])
})
test('fast enough to run on every keystroke', () => {
  const started = performance.now()
  for (const q of ['a', 'at', 'att', 'atta', 'attac', 'attack', 'naurto', 'qzxqzx']) search(index, q)
  const each = (performance.now() - started) / 8
  console.log(`${index.length} titles, ${each.toFixed(1)} ms per keystroke`)
  assert.ok(each < 40)
})
