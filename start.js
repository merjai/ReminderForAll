const { spawn } = require('child_process')
const path = require('path')
const fs = require('fs')

const logFile = path.join(__dirname, 'start.log')
function log(msg) {
  fs.appendFileSync(logFile, new Date().toISOString() + ' ' + msg + '\n')
}

let electronPath
try {
  electronPath = require('electron')
} catch {
  electronPath = path.join(__dirname, 'node_modules', 'electron', 'dist', 'electron.exe')
}

log('Electron yolu: ' + electronPath)

const child = spawn(electronPath, ['.'], {
  cwd: __dirname,
  stdio: 'ignore',
  windowsHide: true,
  detached: true
})

child.on('spawn', () => log('Süreç başladı (PID: ' + child.pid + ')'))
child.on('error', (err) => log('HATA: ' + err.message))
child.on('exit', (code, signal) => log('Çıkış kodu: ' + code + ' sinyal: ' + signal))

setTimeout(() => {
  log('Ana süreç sonlanıyor')
  process.exit(0)
}, 5000)