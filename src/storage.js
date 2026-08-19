const fs = require('fs')
const path = require('path')

function getDefaultSettings() {
  return { sound: 'chime' }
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

function validateData(data) {
  const events = Array.isArray(data.events) ? data.events : []
  const valid = events.filter(
    (e) => e && typeof e.title === 'string' && e.title.trim() !== '' && e.date && e.color
  )
  return { events: valid, settings: { ...getDefaultSettings(), ...(data.settings || {}) } }
}

function migrate(oldPath, newPath) {
  if (!fs.existsSync(newPath) && fs.existsSync(oldPath)) {
    fs.copyFileSync(oldPath, newPath)
  }
}

module.exports = { readData, writeData, validateData, migrate, getDefaultSettings }
