const fs = require('fs')
const path = require('path')

const REMINDER_SOUNDS = ['tik', 'bip', 'zil']

function getDefaultSettings() {
  return { sound: 'chime', reminderSound: 'tik' }
}

function readData(filePath) {
  try {
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf-8'))
    if (Array.isArray(raw)) return { events: raw, settings: getDefaultSettings() }
    return { events: raw.events || [], settings: { ...getDefaultSettings(), ...(raw.settings || {}) } }
  } catch {
    return { events: [], settings: getDefaultSettings() }
  }
}

function writeData(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8')
}

function sanitizeReminders(reminders) {
  if (!Array.isArray(reminders)) return []
  return reminders
    .filter(
      (r) => r && typeof r.minutesBefore === 'number' && Number.isFinite(r.minutesBefore) && r.minutesBefore > 0
    )
    .map((r) => ({ id: r.id, minutesBefore: r.minutesBefore, fired: !!r.fired }))
}

function validateData(data) {
  const events = Array.isArray(data.events) ? data.events : []
  const valid = events
    .filter(
      (e) => e && typeof e.title === 'string' && e.title.trim() !== '' && e.date && e.color
    )
    .map((e) => ({ ...e, reminders: sanitizeReminders(e.reminders) }))
  const base = getDefaultSettings()
  const settings = { ...base, ...(data.settings || {}) }
  if (!REMINDER_SOUNDS.includes(settings.reminderSound)) settings.reminderSound = base.reminderSound
  return { events: valid, settings }
}

function migrate(oldPath, newPath) {
  if (!fs.existsSync(newPath) && fs.existsSync(oldPath)) {
    fs.copyFileSync(oldPath, newPath)
  }
}

module.exports = { readData, writeData, validateData, migrate, getDefaultSettings }
