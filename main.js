const { app, BrowserWindow, ipcMain } = require('electron')
const path = require('path')
const fs = require('fs')

let mainWindow

const gotTheLock = app.requestSingleInstanceLock()
if (!gotTheLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.show()
      mainWindow.focus()
    }
  })

  app.whenReady().then(() => {
    migrateOldData()
    createWindow()

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
  })

  app.on('window-all-closed', () => {
    app.quit()
  })
}

function getDataFile() {
  return path.join(app.getPath('userData'), 'agenda-data.json')
}

function getOldDataFile() {
  return path.join(app.getPath('userData'), '..', 'ajanda', 'agenda-data.json')
}

function getDefaultSettings() {
  return { sound: 'chime' }
}

function migrateOldData() {
  const oldFile = getOldDataFile()
  const newFile = getDataFile()
  if (!fs.existsSync(newFile) && fs.existsSync(oldFile)) {
    try {
      fs.copyFileSync(oldFile, newFile)
      console.log('Eski veriler yeni konuma taşındı:', oldFile)
    } catch (err) {
      console.error('Veri taşıma hatası:', err.message)
    }
  }
}

function readData() {
  try {
    const raw = JSON.parse(fs.readFileSync(getDataFile(), 'utf-8'))
    if (Array.isArray(raw)) return { events: raw, settings: getDefaultSettings() }
    return { events: raw.events || [], settings: { ...getDefaultSettings(), ...(raw.settings || {}) } }
  } catch {
    return { events: [], settings: getDefaultSettings() }
  }
}

function writeData(data) {
  const file = getDataFile()
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf-8')
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1100,
    height: 750,
    minWidth: 800,
    minHeight: 600,
    backgroundColor: '#0f0c29',
    title: 'ReminderForAll',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  mainWindow.loadFile('index.html')

  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

ipcMain.handle('load-data', () => readData())
ipcMain.handle('save-data', (_event, data) => {
  writeData(data)
  return true
})