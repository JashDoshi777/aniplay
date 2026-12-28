import { test } from 'node:test'
import assert from 'node:assert/strict'
import { slideDirection, swipeDirection, tapZone } from '../src/lib/gesture.ts'

test('only the outer thirds of the video skip', () => {
  assert.equal(tapZone(10, 300), -1)
  assert.equal(tapZone(150, 300), 0)
  assert.equal(tapZone(290, 300), 1)
})

test('swipes must be long and mostly sideways', () => {
  assert.equal(swipeDirection(-80, 5), 1)
  assert.equal(swipeDirection(80, 5), -1)
  assert.equal(swipeDirection(30, 0), 0)
  assert.equal(swipeDirection(80, 70), 0)
})

test('pages slide by how deep they are', () => {
  assert.equal(slideDirection('/', '/anime/1'), 1)
  assert.equal(slideDirection('/anime/1', '/watch/1/2'), 1)
  assert.equal(slideDirection('/watch/1/2', '/anime/1'), -1)
  assert.equal(slideDirection('/browse', '/list'), 0)
})
