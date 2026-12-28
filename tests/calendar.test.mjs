import { test } from 'node:test'
import assert from 'node:assert/strict'
import { calendarFile } from '../src/lib/calendar.ts'

const file = calendarFile([{ id: 5, episode: 3, title: 'A, B; C', airingAt: Date.UTC(2027, 0, 1, 12) / 1000, estimated: true }], 'https://example.test', 0)

test('each airing becomes a timed event with a reminder', () => {
  assert.match(file, /DTSTART:20270101T120000Z\r\nDTEND:20270101T122400Z/)
  assert.match(file, /URL:https:\/\/example\.test\/anime\/5/)
  assert.match(file, /BEGIN:VALARM/)
  assert.ok(file.startsWith('BEGIN:VCALENDAR\r\n') && file.endsWith('END:VCALENDAR\r\n'))
})

test('titles are escaped and estimates are labelled', () => {
  assert.ok(file.includes('SUMMARY:A\\, B\\; C · Episode 3 (estimated)'))
})
