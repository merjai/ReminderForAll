const test = require('node:test')
const assert = require('node:assert')
const { getDueReminders, formatReminderCountdown } = require('../src/reminders')

test('getDueReminders returns unfired reminders whose time has come', () => {
  const events = [
    {
      id: 'e1', title: 'Sınav', date: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
      reminders: [
        { id: 'r1', minutesBefore: 30, fired: false },
        { id: 'r2', minutesBefore: 5, fired: false }
      ]
    }
  ]
  const due = getDueReminders(events)
  assert.strictEqual(due.length, 1)
  assert.strictEqual(due[0].reminder.id, 'r1')
})

test('getDueReminders skips fired reminders and completed events', () => {
  const events = [
    {
      id: 'e1', title: 'A', date: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
      reminders: [
        { id: 'r1', minutesBefore: 30, fired: true },
        { id: 'r2', minutesBefore: 5, fired: false }
      ]
    },
    {
      id: 'e2', title: 'B', completed: true, date: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
      reminders: [{ id: 'r3', minutesBefore: 30, fired: false }]
    }
  ]
  const due = getDueReminders(events)
  assert.strictEqual(due.length, 0)
})

test('getDueReminders ignores events without reminders', () => {
  const events = [
    { id: 'e1', title: 'C', date: new Date(Date.now() - 60 * 1000).toISOString() }
  ]
  const due = getDueReminders(events)
  assert.strictEqual(due.length, 0)
})

test('formatReminderCountdown formats minutes', () => {
  assert.strictEqual(formatReminderCountdown(10), '10 dakika kaldı')
})

test('formatReminderCountdown formats hours', () => {
  assert.strictEqual(formatReminderCountdown(300), '5 saat kaldı')
})

test('formatReminderCountdown formats days', () => {
  assert.strictEqual(formatReminderCountdown(1440), '1 gün kaldı')
})

test('formatReminderCountdown formats weeks', () => {
  assert.strictEqual(formatReminderCountdown(10080), '1 hafta kaldı')
})
