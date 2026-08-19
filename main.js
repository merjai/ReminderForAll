const { app, BrowserWindow, ipcMain } = require('electron')
const path = require('path')
const fs = require('fs')

let mainWindow

function getDataFile() {
  return path.join(app.getPath('userData'), 'agenda-data.json')
}

function getDefaultSettings() {
  return { sound: 'chime' }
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
  fs.writeFileSync(getDataFile(), JSON.stringify(data, null, 2), 'utf-8')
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
}

app.whenReady().then(() => {
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

ipcMain.handle('load-data', () => readData())
ipcMain.handle('save-data', (_event, data) => {
  writeData(data)
  return true
})