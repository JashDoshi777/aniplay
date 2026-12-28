import { test } from 'node:test'
import assert from 'node:assert/strict'
import { timeLeft, watchedShare } from '../src/lib/progress.ts'

test('time left is rounded and never shows zero minutes', () => {
  assert.equal(timeLeft({ position: 300, duration: 1400 }), '18 min left')
  assert.equal(timeLeft({ position: 100, duration: 120 }), '1 min left')
})

test('unstarted episodes say nothing and nearly finished ones say so', () => {
  assert.equal(timeLeft({ position: 0, duration: 0 }), '')
  assert.equal(timeLeft({ position: 0, duration: 1400 }), '')
  assert.equal(timeLeft({ position: 1390, duration: 1400 }), 'Finished')
})

test('the progress share stays between 0 and 1', () => {
  assert.equal(watchedShare({ position: 2000, duration: 1400 }), 1)
  assert.equal(watchedShare({ position: -5, duration: 1400 }), 0)
  assert.equal(watchedShare({ position: 10, duration: 0 }), 0)
})
