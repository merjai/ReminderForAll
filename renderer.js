let events = []
let currentFilter = 'all'
let selectedColor = '#7c4dff'
let editingId = null
let settings = { sound: 'chime' }
let selectedSound = 'chime'
let audioEl = null

const $ = (id) => document.getElementById(id)

const colors = ['#ff6b6b', '#ffa502', '#ffd93d', '#2ed573', '#1e90ff', '#a55eea', '#ff7feb', '#778ca3']

const SOUNDS = [
  { id: 'chime', name: 'Çan Zili', desc: 'Yumuşak ve zarif çan sesi', file: 'sounds/chime.wav' },
  { id: 'dingdong', name: 'Ding Dong', desc: 'Klasik kapı zili melodisi', file: 'sounds/dingdong.wav' },
  { id: 'happy', name: 'Neşeli', desc: 'Yükselen mutlu melodi', file: 'sounds/happy.wav' },
  { id: 'pop', name: 'Baloncuk', desc: 'Zıplayan pop sesleri', file: 'sounds/pop.wav' },
  { id: 'alarm', name: 'Alarm', desc: 'Dikkat çeken kısa alarm', file: 'sounds/alarm.wav' },
  { id: 'sparkle', name: 'Pırıltı', desc: 'Parıldayan tiz arpej', file: 'sounds/sparkle.wav' }
]

function playSound(soundId) {
  const s = SOUNDS.find(x => x.id === soundId)
  if (!s) return
  if (audioEl) { audioEl.pause(); audioEl = null }
  audioEl = new Audio(s.file)
  audioEl.volume = 0.9
  audioEl.play().catch(() => {})
}

function formatDate(iso) {
  const d = new Date(iso)
  return d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function getTimeLeft(dateStr) {
  const target = new Date(dateStr)
  const now = new Date()
  const diff = target - now

  if (diff < 0) return { status: 'past', text: 'Geçti', days: 0, hours: 0 }

  const totalMinutes = Math.floor(diff / 60000)
  const days = Math.floor(totalMinutes / 1440)
  const hours = Math.floor((totalMinutes % 1440) / 60)
  const minutes = totalMinutes % 60

  let text = ''
  if (days > 0) {
    text = `${days} gün ${hours} saat kaldı`
  } else if (hours > 0) {
    text = `${hours} saat ${minutes} dakika kaldı`
  } else {
    text = `${minutes} dakika kaldı`
  }

  const status = days <= 3 ? 'soon' : 'future'
  return { status, text, days, hours }
}

function getStatus(e) {
  if (e.completed) return 'done'
  const target = new Date(e.date)
  return target < new Date() ? 'past' : 'future'
}

function render() {
  const cardsEl = $('cards')
  const emptyEl = $('empty-state')
  cardsEl.innerHTML = ''

  const sorted = [...events].sort((a, b) => new Date(a.date) - new Date(b.date))

  let filtered = sorted
  if (currentFilter === 'upcoming') filtered = sorted.filter(e => !e.completed && new Date(e.date) >= new Date())
  if (currentFilter === 'completed') filtered = sorted.filter(e => e.completed)

  if (events.length === 0) {
    emptyEl.classList.add('show')
  } else {
    emptyEl.classList.remove('show')
  }

  filtered.forEach((e, i) => {
    const card = document.createElement('div')
    card.className = 'card'
    card.style.setProperty('--card-color', e.color)
    card.style.animationDelay = `${i * 0.05}s`

    const tl = getTimeLeft(e.date)
    const status = getStatus(e)

    let badgeClass = 'future'
    let badgeText = tl.text
    if (status === 'done') { badgeClass = 'done'; badgeText = 'Tamamlandı ✓' }
    else if (status === 'past') { badgeClass = 'past'; badgeText = 'Zamanı geçti' }
    else badgeClass = tl.status

    const icon = status === 'done' ? '✓' : status === 'past' ? '⏰' : '⏳'

    card.innerHTML = `
      <div class="card-top">
        <div>
          <div class="card-title">${escapeHtml(e.title)}</div>
          <div class="card-date">🗓️ ${formatDate(e.date)}</div>
        </div>
        <button class="action-btn delete" title="Sil">🗑️</button>
      </div>
      ${e.note ? `<div class="card-note">${escapeHtml(e.note)}</div>` : ''}
      <div class="countdown-badge ${badgeClass}">${icon} ${badgeText}</div>
      <div class="card-actions">
        <button class="action-btn edit">✏️ Düzenle</button>
        <button class="action-btn toggle">${e.completed ? '↩️ Geri Al' : '✅ Tamamla'}</button>
      </div>
    `

    card.querySelector('.edit').addEventListener('click', () => openModal(e))
    card.querySelector('.toggle').addEventListener('click', () => {
      e.completed = !e.completed
      saveAndRender()
    })
    card.querySelector('.delete').addEventListener('click', () => {
      confirmDialog(`"${e.title}" etkinliği silinsin mi?`).then(ok => {
        if (ok) {
          events = events.filter(ev => ev.id !== e.id)
          saveAndRender()
          showToast('Etkinlik silindi')
        }
      })
    })

    cardsEl.appendChild(card)
  })

  updateStats()
  updateTicker()
}

function escapeHtml(str) {
  const div = document.createElement('div')
  div.textContent = str
  return div.innerHTML
}

function updateStats() {
  const now = new Date()
  $('stat-total').textContent = events.length
  $('stat-upcoming').textContent = events.filter(e => !e.completed && new Date(e.date) >= now).length
  $('stat-done').textContent = events.filter(e => e.completed).length
}

function updateTicker() {
  const upcoming = events
    .filter(e => !e.completed && new Date(e.date) >= new Date())
    .sort((a, b) => new Date(a.date) - new Date(b.date))

  const ticker = $('countdown-ticker')
  if (upcoming.length === 0) {
    ticker.classList.remove('show')
    return
  }
  const next = upcoming[0]
  const tl = getTimeLeft(next.date)
  ticker.textContent = `⏱️ En yakın: ${next.title} — ${tl.text}`
  ticker.classList.add('show')
}

function openModal(e) {
  editingId = e ? e.id : null
  $('modal-title').textContent = e ? 'Etkinliği Düzenle' : 'Yeni Etkinlik'
  $('edit-id').value = e ? e.id : ''
  $('event-title').value = e ? e.title : ''
  $('event-date').value = e ? toLocalInputValue(e.date) : ''
  $('event-note').value = e ? e.note : ''
  selectedColor = e ? e.color : colors[0]
  highlightColors()
  $('modal-overlay').classList.add('show')
  $('event-title').focus()
}

function toLocalInputValue(iso) {
  const d = new Date(iso)
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function closeModal() {
  $('modal-overlay').classList.remove('show')
  editingId = null
}

function highlightColors() {
  document.querySelectorAll('.color-swatch').forEach(sw => {
    sw.classList.toggle('selected', sw.dataset.color === selectedColor)
  })
}

function saveAndRender() {
  window.ajandaAPI.saveData({ events, settings }).then(() => render())
}

function checkDueEvents() {
  const now = new Date()
  let fired = false
  events.forEach(e => {
    if (!e.completed && !e.notified && new Date(e.date) <= now) {
      e.notified = true
      fired = true
    }
  })
  if (fired) {
    window.ajandaAPI.saveData({ events, settings })
    playSound(settings.sound)
    showToast('⏰ Bir etkinlik zamanı geldi!')
    render()
  }
}

function showToast(msg) {
  const toast = $('toast')
  toast.textContent = msg
  toast.classList.add('show')
  clearTimeout(toast._timer)
  toast._timer = setTimeout(() => toast.classList.remove('show'), 2500)
}

function openSettings() {
  selectedSound = settings.sound
  buildSoundList()
  $('settings-overlay').classList.add('show')
}

function closeSettings() {
  $('settings-overlay').classList.remove('show')
}

function buildSoundList() {
  const list = $('sound-list')
  list.innerHTML = ''
  SOUNDS.forEach(s => {
    const item = document.createElement('div')
    item.className = 'sound-item' + (s.id === selectedSound ? ' selected' : '')
    item.innerHTML = `
      <button class="sound-play" title="Önizle">▶</button>
      <div class="sound-info">
        <div class="sound-name">${s.name}</div>
        <div class="sound-desc">${s.desc}</div>
      </div>
      <span class="sound-check">✓</span>
    `
    item.querySelector('.sound-play').addEventListener('click', (e) => {
      e.stopPropagation()
      playSound(s.id)
    })
    item.addEventListener('click', () => {
      selectedSound = s.id
      buildSoundList()
    })
    list.appendChild(item)
  })
}

function saveSettings() {
  settings.sound = selectedSound
  window.ajandaAPI.saveData({ events, settings }).then(() => {
    closeSettings()
    showToast('Bildirim sesi kaydedildi 🔔')
  })
}

function confirmDialog(message) {
  $('confirm-message').textContent = message
  $('confirm-overlay').classList.add('show')
  return new Promise(resolve => {
    const okHandler = () => { cleanup(); resolve(true) }
    const cancelHandler = () => { cleanup(); resolve(false) }
    const cleanup = () => {
      $('confirm-overlay').classList.remove('show')
      $('confirm-ok').removeEventListener('click', okHandler)
      $('confirm-cancel').removeEventListener('click', cancelHandler)
      document.removeEventListener('keydown', keyHandler)
    }
    const keyHandler = (e) => {
      if (e.key === 'Escape') cancelHandler()
      if (e.key === 'Enter') okHandler()
    }
    $('confirm-ok').addEventListener('click', okHandler)
    $('confirm-cancel').addEventListener('click', cancelHandler)
    document.addEventListener('keydown', keyHandler)
    $('confirm-cancel').focus()
  })
}

document.addEventListener('DOMContentLoaded', () => {
  const now = new Date()
  $('current-date').textContent = now.toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  $('header-greeting').textContent = 'Bugünü planla, yarınları kaçırma!'

  // Color swatches
  const picker = $('color-picker')
  picker.innerHTML = ''
  colors.forEach(c => {
    const btn = document.createElement('button')
    btn.className = 'color-swatch'
    btn.dataset.color = c
    btn.style.background = c
    btn.addEventListener('click', () => {
      selectedColor = c
      highlightColors()
    })
    picker.appendChild(btn)
  })
  highlightColors()

  // Navigation
  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'))
      btn.classList.add('active')
      currentFilter = btn.dataset.filter
      render()
    })
  })

  // Buttons
  $('btn-add').addEventListener('click', () => openModal(null))
  $('modal-close').addEventListener('click', closeModal)
  $('modal-cancel').addEventListener('click', closeModal)
  $('modal-save').addEventListener('click', saveEvent)

  $('btn-settings').addEventListener('click', openSettings)
  $('settings-close').addEventListener('click', closeSettings)
  $('settings-cancel').addEventListener('click', closeSettings)
  $('settings-save').addEventListener('click', saveSettings)

  $('settings-overlay').addEventListener('click', (e) => {
    if (e.target === $('settings-overlay')) closeSettings()
  })

  $('modal-overlay').addEventListener('click', (e) => {
    if (e.target === $('modal-overlay')) closeModal()
  })

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if ($('settings-overlay').classList.contains('show')) closeSettings()
      else if (!$('confirm-overlay').classList.contains('show')) closeModal()
    }
  })

  // Load data
  window.ajandaAPI.loadData().then(data => {
    events = (data && data.events) || []
    settings = (data && data.settings) || { sound: 'chime' }
    render()
    setInterval(render, 60000)
    setInterval(checkDueEvents, 3000)
  })
})

function saveEvent() {
  const title = $('event-title').value.trim()
  const date = $('event-date').value
  const note = $('event-note').value.trim()

  if (!title) {
    showToast('Etkinlik adı gerekli')
    return
  }
  if (!date) {
    showToast('Tarih seçmelisin')
    return
  }

  if (editingId) {
    const idx = events.findIndex(e => e.id === editingId)
    if (idx !== -1) {
      events[idx].title = title
      events[idx].date = date
      events[idx].note = note
      events[idx].color = selectedColor
      events[idx].notified = false
    }
    showToast('Etkinlik güncellendi')
  } else {
    events.push({
      id: Date.now().toString(),
      title,
      date,
      note,
      color: selectedColor,
      completed: false,
      notified: false,
      createdAt: new Date().toISOString()
    })
    showToast('Etkinlik eklendi 🎉')
  }

  closeModal()
  saveAndRender()
}