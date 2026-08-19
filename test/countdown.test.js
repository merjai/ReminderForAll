const test = require('node:test')
const assert = require('node:assert')
const { getTimeLeft, formatDate, getStatus } = require('../src/countdown')

test('getTimeLeft marks past events', () => {
  const past = new Date(Date.now() - 60 * 60 * 1000).toISOString()
  const r = getTimeLeft(past)
  assert.strictEqual(r.status, 'past')
  assert.strictEqual(r.text, 'Geçti')
})

test('getTimeLeft shows days for future beyond 3 days', () => {
  const fut = new Date(Date.now() + 5 * 24 * 3600 * 1000).toISOString()
  const r = getTimeLeft(fut)
  assert.strictEqual(r.status, 'future')
  assert.ok(r.text.includes('gün'))
})

test('getTimeLeft shows hours for same day', () => {
  const fut = new Date(Date.now() + 2 * 3600 * 1000).toISOString()
  const r = getTimeLeft(fut)
  assert.strictEqual(r.status, 'soon')
  assert.ok(r.text.includes('saat'))
})

test('getTimeLeft shows minutes under an hour', () => {
  const fut = new Date(Date.now() + 30 * 60 * 1000).toISOString()
  const r = getTimeLeft(fut)
  assert.ok(r.text.includes('dakika'))
})

test('formatDate includes the year', () => {
  const s = formatDate('2026-12-24T18:00:00')
  assert.ok(s.includes('2026'))
})

test('getStatus distinguishes done/past/future', () => {
  assert.strictEqual(getStatus({ completed: true, date: '2099-01-01T00:00:00' }), 'done')
  assert.strictEqual(getStatus({ completed: false, date: new Date(Date.now() - 1000).toISOString() }), 'past')
  assert.strictEqual(getStatus({ completed: false, date: new Date(Date.now() + 1000).toISOString() }), 'future')
})
