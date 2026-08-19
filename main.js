const { app, BrowserWindow, ipcMain, Tray, Menu } = require('electron')
const path = require('path')
const { readData, writeData, validateData, migrate } = require('./src/storage')

let mainWindow
let tray = null

const gotTheLock = app.requestSingleInstanceLock()
if (!gotTheLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    showMainWindow()
  })

  app.whenReady().then(() => {
    migrateOldData()
    createWindow()
    createTray()

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
  })

  app.on('window-all-closed', () => {
    if (app.isQuitting) app.quit()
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

function showMainWindow() {
  if (!mainWindow) {
    createWindow()
    return
  }
  if (mainWindow.isMinimized()) mainWindow.restore()
  mainWindow.show()
  mainWindow.focus()
}

function createTray() {
  tray = new Tray(path.join(__dirname, 'build', 'tray-icon.png'))
  tray.setToolTip('ReminderForAll')
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: '📅 Aç', click: () => showMainWindow() },
      { label: '⚡ Hızlı Ekle', click: () => openQuickAdd() },
      {
        label: '🔔 Sesi Değiştir',
        click: () => {
          showMainWindow()
          if (mainWindow) mainWindow.webContents.send('open-settings')
        }
      },
      { type: 'separator' },
      {
        label: '🚪 Çık',
        click: () => {
          app.isQuitting = true
          app.quit()
        }
      }
    ])
  )
  tray.on('double-click', () => showMainWindow())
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

  mainWindow.on('close', (e) => {
    if (!app.isQuitting) {
      e.preventDefault()
      mainWindow.hide()
    }
  })

  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

app.on('before-quit', () => {
  app.isQuitting = true
  if (tray) tray.destroy()
})

ipcMain.handle('load-data', () => readData(getDataFile()))
ipcMain.handle('save-data', (_event, data) => {
  writeData(getDataFile(), validateData(data))
  return true
})