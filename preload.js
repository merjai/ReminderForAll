const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('ajandaAPI', {
  loadData: () => ipcRenderer.invoke('load-data'),
  saveData: (data) => ipcRenderer.invoke('save-data', data),
  quickAdd: (event) => ipcRenderer.invoke('quick-add', event),
  onDataChanged: (callback) => ipcRenderer.on('data-changed', () => callback()),
  onOpenSettings: (callback) => ipcRenderer.on('open-settings', () => callback()),
  onReminderNotify: (callback) => ipcRenderer.on('reminder-notify', (_event, payload) => callback(payload)),
  dismissReminder: () => ipcRenderer.send('reminder-dismiss')
})