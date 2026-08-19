const { app, BrowserWindow, ipcMain } = require('electron')
const path = require('path')
const { readData, writeData, validateData, migrate } = require('./src/storage')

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

function migrateOldData() {
  migrate(getOldDataFile(), getDataFile())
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

ipcMain.handle('load-data', () => readData(getDataFile()))
ipcMain.handle('save-data', (_event, data) => {
  writeData(getDataFile(), validateData(data))
  return true
})