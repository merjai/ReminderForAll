const REMINDER_SOUNDS = {
  tik: 'sounds/tik.wav',
  bip: 'sounds/bip.wav',
  zil: 'sounds/zil.wav'
}

let closeTimer = null

function closeWindow() {
  window.ajandaAPI.dismissReminder()
}

window.ajandaAPI.onReminderNotify((payload) => {
  document.getElementById('reminder-title').textContent = payload.title
  document.getElementById('reminder-sub').textContent = payload.countdown
  const audio = new Audio(REMINDER_SOUNDS[payload.sound] || REMINDER_SOUNDS.tik)
  audio.volume = 0.9
  audio.play().catch(() => {})
  clearTimeout(closeTimer)
  closeTimer = setTimeout(closeWindow, 15000)
})

document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('reminder-ok').addEventListener('click', closeWindow)
})
