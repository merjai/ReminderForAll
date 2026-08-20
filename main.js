const { app, BrowserWindow, ipcMain, Tray, Menu, dialog, Notification } = require('electron')
const path = require('path')
const { readData, writeData, validateData, migrate } = require('./src/storage')
const { getDueReminders, formatReminderCountdown } = require('./src/reminders')
const { COLORS } = require('./src/constants')
const { autoUpdater } = require('electron-updater')

let mainWindow
let quickAddWindow = null
let reminderWindow = null
let tray = null

function openQuickAdd() {
  if (quickAddWindow) {
    quickAddWindow.focus()
    return
  }
  quickAddWindow = new BrowserWindow({
    width: 420,
    height: 520,
    frame: false,
    alwaysOnTop: true,
    resizable: false,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  })
  quickAddWindow.loadFile('quick-add.html')
  quickAddWindow.once('ready-to-show', () => quickAddWindow.show())
  quickAddWindow.on('closed', () => {
    quickAddWindow = null
  })
}

function showReminderWindow(payload) {
  if (reminderWindow) {
    reminderWindow.focus()
    return
  }
  reminderWindow = new BrowserWindow({
    width: 360,
    height: 200,
    frame: false,
    alwaysOnTop: true,
    resizable: false,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  })
  reminderWindow.loadFile('reminder.html')
  reminderWindow.once('ready-to-show', () => {
    reminderWindow.show()
    reminderWindow.webContents.send('reminder-notify', payload)
  })
  reminderWindow.on('closed', () => {
    reminderWindow = null
  })
}

function triggerReminder(event, reminder, sound) {
  const countdown = formatReminderCountdown(reminder.minutesBefore)
  new Notification({
    title: 'ReminderForAll',
    body: `${event.title} — ${countdown}`
  }).show()
  showReminderWindow({ title: event.title, countdown, sound })
}

function scanReminders() {
  const data = readData(getDataFile())
  const sound = data.settings.reminderSound || 'tik'
  const due = getDueReminders(data.events)
  if (due.length === 0) return
  for (const { event, reminder } of due) {
    reminder.fired = true
    triggerReminder(event, reminder, sound)
  }
  writeData(getDataFile(), validateData(data))
}

function skipLateReminders() {
  const data = readData(getDataFile())
  const late = getDueReminders(data.events)
  if (late.length === 0) return
  for (const { reminder } of late) {
    reminder.fired = true
  }
  writeData(getDataFile(), validateData(data))
}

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
    skipLateReminders()
    setInterval(scanReminders, 5000)
    setupAutoUpdater()
    if (app.isPackaged) {
      autoUpdater.checkForUpdates().catch(() => {})
    }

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
          if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('open-settings')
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
ipcMain.on('reminder-dismiss', () => {
  if (reminderWindow) reminderWindow.close()
})
ipcMain.handle('save-data', (_event, data) => {
  writeData(getDataFile(), validateData(data))
  return true
})
ipcMain.handle('quick-add', (_event, event) => {
  const title = String(event.title || '').trim()
  const date = String(event.date || '')
  if (!title || !date) return { ok: false }
  if (isNaN(new Date(date).getTime())) return { ok: false }

  const color = COLORS.includes(event.color) ? event.color : COLORS[0]

  try {
    const data = validateData(readData(getDataFile()))
    data.events.push({
      id: Date.now().toString(),
      title,
      date,
      note: String(event.note || '').trim(),
      color,
      completed: false,
      notified: false,
      createdAt: new Date().toISOString()
    })
    writeData(getDataFile(), data)

    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('data-changed')
    }
    return { ok: true, id: data.events[data.events.length - 1].id }
  } catch (err) {
    console.error('Hızlı ekleme kaydedilemedi:', err)
    return { ok: false }
  }
})

function setupAutoUpdater() {
  autoUpdater.on('update-available', () => {
    dialog.showMessageBox(mainWindow, {
      type: 'info',
      title: 'ReminderForAll Güncelleme',
      message: 'Yeni bir sürüm mevcut. İndiriliyor...',
      buttons: ['Tamam']
    })
  })

  autoUpdater.on('update-downloaded', () => {
    dialog.showMessageBox(mainWindow, {
      type: 'info',
      title: 'ReminderForAll Güncelleme',
      message: 'Güncelleme indirildi. Uygulama yeniden başlatılacak.',
      buttons: ['Şimdi Yeniden Başlat', 'Daha Sonra'],
      defaultId: 0,
      cancelId: 1
    }).then(({ response }) => {
      if (response === 0) {
        app.isQuitting = true
        autoUpdater.quitAndInstall()
      }
    })
  })

  autoUpdater.on('error', () => {
    // Sessizce başarısız ol — kullanıcı deneyimini bozma
  })
}