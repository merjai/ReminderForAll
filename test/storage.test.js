const test = require('node:test')
const assert = require('node:assert')
const fs = require('fs')
const os = require('os')
const path = require('path')
const { readData, writeData, validateData, migrate } = require('../src/storage')

function tmpDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'rfa-'))
}

test('readData returns defaults when file missing', () => {
  const dir = tmpDir()
  const data = readData(path.join(dir, 'nope.json'))
  assert.deepStrictEqual(data, { events: [], settings: { sound: 'chime' } })
})

test('readData returns defaults on invalid JSON', () => {
  const dir = tmpDir()
  const file = path.join(dir, 'x.json')
  fs.writeFileSync(file, 'not json{')
  const data = readData(file)
  assert.deepStrictEqual(data, { events: [], settings: { sound: 'chime' } })
})

test('writeData then readData roundtrips', () => {
  const dir = tmpDir()
  const file = path.join(dir, 'x.json')
  const payload = {
    events: [{ id: '1', title: 'Test', date: '2026-01-01T10:00', color: '#fff' }],
    settings: { sound: 'pop' }
  }
  writeData(file, payload)
  assert.deepStrictEqual(readData(file), payload)
})

test('readData wraps old array format', () => {
  const dir = tmpDir()
  const file = path.join(dir, 'x.json')
  const evs = [{ id: '1', title: 'Eski', date: '2026-01-01T10:00', color: '#fff' }]
  fs.writeFileSync(file, JSON.stringify(evs))
  const data = readData(file)
  assert.deepStrictEqual(data.events, evs)
  assert.deepStrictEqual(data.settings, { sound: 'chime' })
})

test('migrate copies only when target missing', () => {
  const dir = tmpDir()
  const oldPath = path.join(dir, 'old.json')
  const newPath = path.join(dir, 'new.json')
  fs.writeFileSync(oldPath, '{"events":[]}')
  migrate(oldPath, newPath)
  assert.ok(fs.existsSync(newPath))
  const first = fs.readFileSync(newPath, 'utf-8')
  fs.writeFileSync(newPath, '{"events":[]}')
  migrate(oldPath, newPath)
  assert.strictEqual(fs.readFileSync(newPath, 'utf-8'), first)
})

test('validateData filters malformed events', () => {
  const data = {
    events: [
      { id: '1', title: 'İyi', date: '2026-01-01T10:00', color: '#fff' },
      { id: '2', date: '2026-01-01T10:00', color: '#fff' },
      { id: '3', title: '', date: '2026-01-01T10:00', color: '#fff' },
      null
    ],
    settings: {}
  }
  const out = validateData(data)
  assert.strictEqual(out.events.length, 1)
  assert.strictEqual(out.events[0].id, '1')
  assert.deepStrictEqual(out.settings, { sound: 'chime' })
})
