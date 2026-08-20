# ReminderForAll v1.2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** v1.2'yi uygulamak: canlı geri sayımda saniye, etkinlik başına birden fazla hatırlatıcı (native bildirim + uygulama içi pencere + ses), 3 çeşit tik sesi ve genel hatırlatıcı sesi ayarı.

**Architecture:** Hatırlatıcı mantığı (`getDueReminders`, `formatReminderCountdown`) mevcut modüler desene uygun saf bir modüle (`src/reminders.js`) ayrılır ve test edilir. Main process 5 sn'lik tarayıcı ile taranır, tetiklenen hatırlatıcılar `fired` işaretlenir, native bildirim + çerçevesiz reminder penceresi gösterilir. Renderer'da form hatırlatıcı bölümü, ayarlar ikinci ses listesi ve 1 sn'lik hafif güncelleyici eklenir. `validateData` geriye uyumlu şekilde `reminders` alanını korur.

**Tech Stack:** Node.js (yerleşik `node:test`), Electron (BrowserWindow, Notification, ipcMain), Web Audio sentezi ile WAV (`sounds/generate-sounds.js`).

**Spec:** `docs/superpowers/specs/2026-08-20-reminderforall-v1.2-design.md`

## Global Constraints

- Node sürümü: Electron 33'ün Node'u (20.x) — `node:test` mevcut, dış test bağımlılığı eklenmez.
- `src/storage.js`, `src/countdown.js`, `src/reminders.js` içinde `require('electron')` yok — Electron bağımlılığı `main.js`'te kalır.
- Hatırlatıcı süreleri **dakika** cinsinden saklanır: `{ id, minutesBefore, fired: false }`. 1 hafta=10080, 1 gün=1440, 5 saat=300, 10 dakika=10.
- `settings.reminderSound` değerleri yalnızca `tik`/`bip`/`zil`; varsayılan `tik`. Mevcut `settings.sound` (etkinlik uyarısı) ayrı kalır, davranışı değişmez.
- Mevcut `checkDueEvents` (renderer'daki etkinlik zamanı geldi uyarısı) aynen kalır — değiştirilmez.
- Hızlı ekleme (`quick-add`) hatırlatıcı içermez, değişmez (kapsam dışı).
- Üretilen ses dosyaları `sounds/` altına yazılır ve commit'lenir; her biri ≥0.5 sn.

---

## Faz A — Veri Modeli + Countdown

### Task 1: `src/storage.js` — reminders koruma + `reminderSound` varsayılanı

**Files:**
- Modify: `src/storage.js`
- Modify: `test/storage.test.js`

**Interfaces:**
- Consumes: yok
- Produces:
  - `getDefaultSettings() -> { sound: 'chime', reminderSound: 'tik' }`
  - `validateData(data) -> { events: Array, settings: Object }` — her etkinlikte `reminders` dizisi (geçersiz girişler düşer), settings'te geçerli `reminderSound`
  - `readData(filePath)` / `writeData(filePath, data)` / `migrate(oldPath, newPath)` davranışı korunur

- [ ] **Step 1: Mevcut test varsayılanlarını güncelle** (`test/storage.test.js`)

`{ sound: 'chime' }` bekleyen 4 assertion'u `{ sound: 'chime', reminderSound: 'tik' }` yap:

```js
// 1. 'readData returns defaults when file missing'
assert.deepStrictEqual(data, { events: [], settings: { sound: 'chime', reminderSound: 'tik' } })

// 2. 'readData returns defaults on invalid JSON'
assert.deepStrictEqual(data, { events: [], settings: { sound: 'chime', reminderSound: 'tik' } })

// 3. 'readData wraps old array format'
assert.deepStrictEqual(data.settings, { sound: 'chime', reminderSound: 'tik' })

// 4. 'validateData filters malformed events'
assert.deepStrictEqual(out.settings, { sound: 'chime', reminderSound: 'tik' })
```

- [ ] **Step 2: Yeni failing testleri ekle** (`test/storage.test.js`, dosya sonuna)

```js
test('validateData adds empty reminders when missing', () => {
  const out = validateData({
    events: [{ id: '1', title: 'X', date: '2026-01-01T10:00', color: '#fff' }],
    settings: {}
  })
  assert.deepStrictEqual(out.events[0].reminders, [])
})

test('validateData drops reminders with invalid minutesBefore', () => {
  const out = validateData({
    events: [{
      id: '1', title: 'X', date: '2026-01-01T10:00', color: '#fff',
      reminders: [
        { id: 'r1', minutesBefore: 10, fired: false },
        { id: 'r2', minutesBefore: -5, fired: false },
        { id: 'r3', minutesBefore: '60', fired: false },
        null
      ]
    }],
    settings: {}
  })
  assert.deepStrictEqual(out.events[0].reminders, [{ id: 'r1', minutesBefore: 10, fired: false }])
})

test('validateData defaults fired to false and keeps reminderSound', () => {
  const out = validateData({
    events: [{ id: '1', title: 'X', date: '2026-01-01T10:00', color: '#fff', reminders: [{ id: 'r1', minutesBefore: 10 }] }],
    settings: { reminderSound: 'bip' }
  })
  assert.strictEqual(out.events[0].reminders[0].fired, false)
  assert.strictEqual(out.settings.reminderSound, 'bip')
})

test('validateData defaults reminderSound to tik when invalid', () => {
  const out = validateData({ events: [], settings: { reminderSound: 'boom' } })
  assert.strictEqual(out.settings.reminderSound, 'tik')
})
```

- [ ] **Step 3: Testleri koş, FAIL olduğunu gör**

Run: `npm test`
Expected: yeni 4 test FAIL (`reminders` ve `reminderSound` eksik)

- [ ] **Step 4: `src/storage.js`'i güncelle**

```js
const fs = require('fs')
const path = require('path')

const REMINDER_SOUNDS = ['tik', 'bip', 'zil']

function getDefaultSettings() {
  return { sound: 'chime', reminderSound: 'tik' }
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

function sanitizeReminders(reminders) {
  if (!Array.isArray(reminders)) return []
  return reminders
    .filter(
      (r) => r && typeof r.minutesBefore === 'number' && Number.isFinite(r.minutesBefore) && r.minutesBefore > 0
    )
    .map((r) => ({ id: r.id, minutesBefore: r.minutesBefore, fired: !!r.fired }))
}

function validateData(data) {
  const events = Array.isArray(data.events) ? data.events : []
  const valid = events
    .filter(
      (e) => e && typeof e.title === 'string' && e.title.trim() !== '' && e.date && e.color
    )
    .map((e) => ({ ...e, reminders: sanitizeReminders(e.reminders) }))
  const base = getDefaultSettings()
  const settings = { ...base, ...(data.settings || {}) }
  if (!REMINDER_SOUNDS.includes(settings.reminderSound)) settings.reminderSound = base.reminderSound
  return { events: valid, settings }
}

function migrate(oldPath, newPath) {
  if (!fs.existsSync(newPath) && fs.existsSync(oldPath)) {
    fs.copyFileSync(oldPath, newPath)
  }
}

module.exports = { readData, writeData, validateData, migrate, getDefaultSettings }
```

- [ ] **Step 5: Testleri koş, PASS olduğunu gör**

Run: `npm test`
Expected: 10 test PASS (6 mevcut + 4 yeni)

- [ ] **Step 6: Commit**

```bash
git add src/storage.js test/storage.test.js
git commit -m "feat: reminders alanı koruması + reminderSound ayarı (storage)"
```

---

### Task 2: `src/countdown.js` — saniye döndürme + yeni metin kuralları

**Files:**
- Modify: `src/countdown.js`
- Modify: `test/countdown.test.js`

**Interfaces:**
- Consumes: yok
- Produces:
  - `getTimeLeft(dateStr) -> { status: 'past'|'soon'|'future', text, days, hours, minutes, seconds }`
  - Metin kuralları: gün→"5 gün 3 saat kaldı", saat→"3 saat 24 dakika kaldı", dakika→"4 dakika 30 saniye kaldı", altı→"45 saniye kaldı"
  - `formatDate(iso)` / `getStatus(e)` davranışı değişmez

- [ ] **Step 1: Yeni failing testleri ekle** (`test/countdown.test.js`, dosya sonuna)

```js
test('getTimeLeft returns seconds for under a minute', () => {
  const fut = new Date(Date.now() + 45 * 1000).toISOString()
  const r = getTimeLeft(fut)
  assert.ok(r.text.includes('saniye'))
  assert.ok(r.seconds >= 43 && r.seconds <= 45)
})

test('getTimeLeft shows minutes and seconds', () => {
  const fut = new Date(Date.now() + 4 * 60 * 1000 + 30 * 1000).toISOString()
  const r = getTimeLeft(fut)
  assert.strictEqual(r.minutes, 4)
  assert.ok(r.seconds >= 29 && r.seconds <= 30)
  assert.ok(r.text.includes('dakika'))
  assert.ok(r.text.includes('saniye'))
})

test('getTimeLeft shows hours without seconds', () => {
  const fut = new Date(Date.now() + 3 * 3600 * 1000 + 24 * 60 * 1000).toISOString()
  const r = getTimeLeft(fut)
  assert.strictEqual(r.hours, 3)
  assert.ok(r.text.includes('saat'))
  assert.ok(!r.text.includes('saniye'))
})

test('getTimeLeft shows days without seconds', () => {
  const fut = new Date(Date.now() + 5 * 24 * 3600 * 1000 + 3 * 3600 * 1000).toISOString()
  const r = getTimeLeft(fut)
  assert.strictEqual(r.days, 5)
  assert.ok(r.text.includes('gün'))
  assert.ok(!r.text.includes('saniye'))
})

test('getTimeLeft includes numeric seconds field', () => {
  const fut = new Date(Date.now() + 2 * 3600 * 1000).toISOString()
  const r = getTimeLeft(fut)
  assert.strictEqual(typeof r.seconds, 'number')
})
```

- [ ] **Step 2: Testleri koş, FAIL olduğunu gör**

Run: `npm test`
Expected: yeni 5 test FAIL (`minutes`/`seconds` alanları ve metin kuralları eksik)

- [ ] **Step 3: `src/countdown.js`'te `getTimeLeft`'i güncelle**

```js
  function getTimeLeft(dateStr) {
    const target = new Date(dateStr)
    const now = new Date()
    const diff = target - now

    if (diff < 0) return { status: 'past', text: 'Geçti', days: 0, hours: 0, minutes: 0, seconds: 0 }

    const totalSeconds = Math.floor(diff / 1000)
    const days = Math.floor(totalSeconds / 86400)
    const hours = Math.floor((totalSeconds % 86400) / 3600)
    const minutes = Math.floor((totalSeconds % 3600) / 60)
    const seconds = totalSeconds % 60

    let text = ''
    if (days > 0) text = `${days} gün ${hours} saat kaldı`
    else if (hours > 0) text = `${hours} saat ${minutes} dakika kaldı`
    else if (minutes > 0) text = `${minutes} dakika ${seconds} saniye kaldı`
    else text = `${seconds} saniye kaldı`

    const status = days <= 3 ? 'soon' : 'future'
    return { status, text, days, hours, minutes, seconds }
  }
```

- [ ] **Step 4: Testleri koş, PASS olduğunu gör**

Run: `npm test`
Expected: 16 test PASS (11 countdown + 10 storage − 5 countdown mevcut 6 + 5 yeni = 11; toplam 10 + 11 = 21)

Not: mevcut `getTimeLeft shows minutes under an hour` testi `text.includes('dakika')` kontrol eder — yeni "4 dakika 30 saniye kaldı" biçimiyle hâlâ geçer.

- [ ] **Step 5: Commit**

```bash
git add src/countdown.js test/countdown.test.js
git commit -m "feat: countdown saniye döndürür + yeni metin kuralları"
```

---

## Faz B — Tik Sesleri

### Task 3: `sounds/generate-sounds.js` — tik/bip/zil üretimi

**Files:**
- Modify: `sounds/generate-sounds.js`
- Create: `sounds/tik.wav`, `sounds/bip.wav`, `sounds/zil.wav` (üretilen)

**Interfaces:**
- Consumes: mevcut yardımcılar (`writeWav`, `mix`, `addEcho`, `midi`, `churchBell`, `triangleHit`, `SAMPLE_RATE`)
- Produces: `sounds/tik.wav`, `sounds/bip.wav`, `sounds/zil.wav` (≥0.5 sn) — Task 5 (reminder penceresi) ve Task 8 (ayarlar) kullanır

- [ ] **Step 1: Sentez fonksiyonlarını ekle** (`sounds/generate-sounds.js`, `triangleHit` tanımından sonra)

```js
function click(freq, dur, vol = 0.7) {
  const n = Math.floor(SAMPLE_RATE * dur)
  const s = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE
    const env = Math.min(1, t / 0.001) * Math.exp(-35 * t)
    s[i] = Math.sin(2 * Math.PI * freq * t) * env * vol
  }
  return s
}

function beep(freq, dur, vol = 0.4) {
  const n = Math.floor(SAMPLE_RATE * dur)
  const s = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE
    const env = Math.min(1, t / 0.005) * Math.min(1, (dur - t) / 0.02)
    s[i] = (Math.sin(2 * Math.PI * freq * t) > 0 ? 0.6 : -0.6) * env * vol
  }
  return s
}
```

- [ ] **Step 2: Kompozisyonları ekle** (`composeSparkle` tanımından sonra)

```js
// KLASİK TİK (tik-tak): iki kısa tık
function composeTik() {
  const dur = 0.8
  const parts = []
  parts.push({ at: 0, samples: click(1200, 0.12, 0.7) })
  parts.push({ at: 0.35, samples: click(900, 0.12, 0.6) })
  return addEcho(mix(dur, parts), 0.1, 0.15, 2)
}

// DİJİTAL BİP: iki kısa bip
function composeBip() {
  const dur = 0.9
  const parts = []
  parts.push({ at: 0, samples: beep(880, 0.2, 0.5) })
  parts.push({ at: 0.35, samples: beep(1100, 0.2, 0.5) })
  return addEcho(mix(dur, parts), 0.12, 0.2, 2)
}

// ZİL / ÇINGIRAK: çan vuruşu + çıngırak
function composeZil() {
  const dur = 1.0
  const parts = []
  parts.push({ at: 0, samples: churchBell(midi(79), 0.9, 0.6) })
  parts.push({ at: 0.25, samples: triangleHit(midi(88), 0.7, 0.25) })
  return addEcho(mix(dur, parts), 0.15, 0.25, 3)
}
```

- [ ] **Step 3: `compositions` haritasına ekle**

```js
const compositions = {
  'chime.wav': composeChime,
  'dingdong.wav': composeDingDong,
  'happy.wav': composeHappy,
  'pop.wav': composePop,
  'alarm.wav': composeAlarm,
  'sparkle.wav': composeSparkle,
  'tik.wav': composeTik,
  'bip.wav': composeBip,
  'zil.wav': composeZil
}
```

- [ ] **Step 4: Script'i çalıştır ve üretilen dosyaları doğrula**

Run: `node sounds/generate-sounds.js`
Expected: çıktıda `Üretildi: tik.wav`, `bip.wav`, `zil.wav` satırları

Run: `node -e "const fs=require('fs'); for (const f of ['tik','bip','zil']) { const b=fs.readFileSync('sounds/'+f+'.wav'); const dur=b.readUInt32LE(28)/44100; console.log(f, 'OK' , dur.toFixed(2)+'sn') }"`
Expected: üç dosya da mevcut ve süre ≥ 0.50 sn

- [ ] **Step 5: Commit**

```bash
git add sounds/generate-sounds.js sounds/tik.wav sounds/bip.wav sounds/zil.wav
git commit -m "feat: hatırlatıcı tik/bip/zil sesleri"
```

---

## Faz C — Hatırlatıcı Tarayıcı + Bildirim

### Task 4: `src/reminders.js` — saf tetikleme mantığı + testler

**Files:**
- Create: `src/reminders.js`
- Create: `test/reminders.test.js`

**Interfaces:**
- Consumes: yok
- Produces:
  - `getDueReminders(events, now = Date.now()) -> Array<{ event, reminder }>` — tetiklenmemiş ve süresi dolmuş hatırlatıcılar
  - `formatReminderCountdown(minutesBefore) -> string` — "10 dakika kaldı" / "5 saat kaldı" / "1 gün kaldı" / "1 hafta kaldı"

- [ ] **Step 1: Failing testleri yaz** (`test/reminders.test.js`)

```js
const test = require('node:test')
const assert = require('node:assert')
const { getDueReminders, formatReminderCountdown } = require('../src/reminders')

test('getDueReminders returns unfired reminders whose time has come', () => {
  const events = [
    {
      id: 'e1', title: 'Sınav', date: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
      reminders: [
        { id: 'r1', minutesBefore: 30, fired: false },
        { id: 'r2', minutesBefore: 5, fired: false }
      ]
    }
  ]
  const due = getDueReminders(events)
  assert.strictEqual(due.length, 1)
  assert.strictEqual(due[0].reminder.id, 'r1')
})

test('getDueReminders skips fired reminders and completed events', () => {
  const events = [
    {
      id: 'e1', title: 'A', date: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
      reminders: [
        { id: 'r1', minutesBefore: 30, fired: true },
        { id: 'r2', minutesBefore: 5, fired: false }
      ]
    },
    {
      id: 'e2', title: 'B', completed: true, date: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
      reminders: [{ id: 'r3', minutesBefore: 30, fired: false }]
    }
  ]
  const due = getDueReminders(events)
  assert.strictEqual(due.length, 0)
})

test('getDueReminders ignores events without reminders', () => {
  const events = [
    { id: 'e1', title: 'C', date: new Date(Date.now() - 60 * 1000).toISOString() }
  ]
  const due = getDueReminders(events)
  assert.strictEqual(due.length, 0)
})

test('formatReminderCountdown formats minutes', () => {
  assert.strictEqual(formatReminderCountdown(10), '10 dakika kaldı')
})

test('formatReminderCountdown formats hours', () => {
  assert.strictEqual(formatReminderCountdown(300), '5 saat kaldı')
})

test('formatReminderCountdown formats days', () => {
  assert.strictEqual(formatReminderCountdown(1440), '1 gün kaldı')
})

test('formatReminderCountdown formats weeks', () => {
  assert.strictEqual(formatReminderCountdown(10080), '1 hafta kaldı')
})
```

- [ ] **Step 2: Testleri koş, FAIL olduğunu gör**

Run: `npm test`
Expected: `Error: Cannot find module '../src/reminders'`

- [ ] **Step 3: `src/reminders.js`'i yaz**

```js
const MINUTE = 60000

function formatReminderCountdown(minutesBefore) {
  if (minutesBefore >= 10080 && minutesBefore % 10080 === 0) return `${minutesBefore / 10080} hafta kaldı`
  if (minutesBefore >= 1440 && minutesBefore % 1440 === 0) return `${minutesBefore / 1440} gün kaldı`
  if (minutesBefore >= 60 && minutesBefore % 60 === 0) return `${minutesBefore / 60} saat kaldı`
  return `${minutesBefore} dakika kaldı`
}

function getDueReminders(events, now = Date.now()) {
  const due = []
  for (const e of events) {
    if (e.completed) continue
    const target = new Date(e.date).getTime()
    if (isNaN(target)) continue
    for (const r of e.reminders || []) {
      if (r.fired) continue
      if (target - r.minutesBefore * MINUTE <= now) {
        due.push({ event: e, reminder: r })
      }
    }
  }
  return due
}

module.exports = { getDueReminders, formatReminderCountdown }
```

- [ ] **Step 4: Testleri koş, PASS olduğunu gör**

Run: `npm test`
Expected: 7 yeni test PASS (toplam 28)

- [ ] **Step 5: Commit**

```bash
git add src/reminders.js test/reminders.test.js
git commit -m "feat: hatırlatıcı tetikleme mantığı modülü + testler"
```

---

### Task 5: Reminder penceresi + preload köprüsü

**Files:**
- Create: `reminder.html`
- Create: `reminder-renderer.js`
- Modify: `preload.js`
- Modify: `styles.css` (reminder pencere stilleri)
- Modify: `main.js` (pencere oluşturma + `reminder-dismiss` IPC)

**Interfaces:**
- Consumes: Task 3'ten `sounds/tik.wav|bip.wav|zil.wav`; `window.ajandaAPI.onReminderNotify` / `dismissReminder` (bu task)
- Produces:
  - `preload.js`: `onReminderNotify(callback)`, `dismissReminder()`
  - `main.js`: `showReminderWindow(payload)` — payload `{ title, countdown, sound }`; `reminder-dismiss` IPC (Task 6 kullanır)

- [ ] **Step 1: `preload.js`'e reminder köprüsünü ekle**

```js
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
```

- [ ] **Step 2: `reminder.html`'i yaz**

```html
<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8" />
  <title>Hatırlatıcı</title>
  <link rel="stylesheet" href="styles.css" />
</head>
<body class="reminder-body">
  <div class="reminder-card">
    <div class="reminder-icon">🔔</div>
    <div class="reminder-title" id="reminder-title"></div>
    <div class="reminder-sub" id="reminder-sub"></div>
    <button class="btn-save" id="reminder-ok">Tamam</button>
  </div>
  <script src="src/constants.js"></script>
  <script src="reminder-renderer.js"></script>
</body>
</html>
```

- [ ] **Step 3: `reminder-renderer.js`'i yaz**

```js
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
```

- [ ] **Step 4: `styles.css`'e reminder stillerini ekle** (dosya sonuna)

```css
.reminder-body {
  margin: 0;
  background: transparent;
  overflow: hidden;
  user-select: none;
}

.reminder-card {
  width: 100vw;
  height: 100vh;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 24px;
  background: linear-gradient(135deg, #0f0c29, #302b63, #24243e);
  border: 1px solid rgba(255, 255, 255, 0.15);
  border-radius: 16px;
  box-sizing: border-box;
}

.reminder-icon {
  font-size: 42px;
  animation: reminder-bounce 1s infinite alternate;
}

@keyframes reminder-bounce {
  from { transform: translateY(0); }
  to { transform: translateY(-6px); }
}

.reminder-title {
  color: #fff;
  font-size: 18px;
  font-weight: 700;
  text-align: center;
  word-break: break-word;
}

.reminder-sub {
  color: rgba(255, 255, 255, 0.75);
  font-size: 14px;
  text-align: center;
}
```

- [ ] **Step 5: `main.js`'e pencere yönetimini ekle** (değişken tanımlarına `reminderWindow` ekle, sonra fonksiyonları ekle)

Değişken bloğu:

```js
let mainWindow
let quickAddWindow = null
let reminderWindow = null
let tray = null
```

Fonksiyonlar (`openQuickAdd` tanımından sonra):

```js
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
```

IPC (diğer `ipcMain` handler'larının yanına):

```js
ipcMain.on('reminder-dismiss', () => {
  if (reminderWindow) reminderWindow.close()
})
```

- [ ] **Step 6: Sözdizimini doğrula**

Run: `node --check main.js`
Run: `node --check reminder-renderer.js`
Run: `node --check preload.js`
Expected: her üçü de çıktısız başarı

- [ ] **Step 7: Commit**

```bash
git add reminder.html reminder-renderer.js preload.js styles.css main.js
git commit -m "feat: reminder bildirim penceresi + preload köprüsü"
```

---

### Task 6: `main.js` — tarayıcı + native bildirim + geç atlama

**Files:**
- Modify: `main.js`

**Interfaces:**
- Consumes: Task 4'ten `getDueReminders(events)`, `formatReminderCountdown(minutesBefore)`; Task 5'ten `showReminderWindow(payload)`
- Produces: `scanReminders()`, `skipLateReminders()` — whenReady'de çağrılır

- [ ] **Step 1: import'ları güncelle** (`main.js` üst kısım)

```js
const { app, BrowserWindow, ipcMain, Tray, Menu, dialog, Notification } = require('electron')
const path = require('path')
const { readData, writeData, validateData, migrate } = require('./src/storage')
const { getDueReminders, formatReminderCountdown } = require('./src/reminders')
const { COLORS } = require('./src/constants')
const { autoUpdater } = require('electron-updater')
```

- [ ] **Step 2: Tarayıcı + bildirim + geç atlama fonksiyonlarını ekle** (`openQuickAdd`/`showReminderWindow` fonksiyonlarından sonra)

```js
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
```

- [ ] **Step 3: `whenReady` bloğuna tarayıcıyı başlat** (`setupAutoUpdater()` çağrısından önce)

```js
    migrateOldData()
    createWindow()
    createTray()
    skipLateReminders()
    setInterval(scanReminders, 5000)
    setupAutoUpdater()
```

- [ ] **Step 4: Sözdizimini doğrula**

Run: `node --check main.js`
Expected: çıktı yok (başarı)

- [ ] **Step 5: `npm test` koş, mevcut testlerin bozulmadığını gör**

Run: `npm test`
Expected: 28 test PASS

- [ ] **Step 6: Commit**

```bash
git add main.js
git commit -m "feat: hatırlatıcı tarayıcı + native bildirim + geç hatırlatıcı atlama"
```

---

## Faz D — UI

### Task 7: Form hatırlatıcı bölümü + chip listesi

**Files:**
- Modify: `index.html` (modal form)
- Modify: `renderer.js` (state, openModal, renderReminderChips, saveEvent)
- Modify: `styles.css` (chip/preset stilleri)

**Interfaces:**
- Consumes: yok
- Produces:
  - `renderer.js` durumu: `reminderDraft` — `Array<{ id, minutesBefore }>`
  - `saveEvent` çıktısında etkinliklere `reminders` alanı (Task 6 tarayıcı tüketir)

- [ ] **Step 1: `index.html`'e form bölümünü ekle** (`event-note` alanından sonra, modal-body içinde)

```html
        <div class="field">
          <label>🔔 Hatırlatıcılar</label>
          <button type="button" class="btn-reminder-toggle" id="reminder-toggle">+ Hatırlatıcı eklemek ister misin?</button>
          <div class="reminder-section" id="reminder-section" style="display:none">
            <div class="reminder-presets">
              <button type="button" class="preset-btn" data-minutes="10">10 dk</button>
              <button type="button" class="preset-btn" data-minutes="60">1 saat</button>
              <button type="button" class="preset-btn" data-minutes="180">3 saat</button>
              <button type="button" class="preset-btn" data-minutes="1440">1 gün</button>
              <button type="button" class="preset-btn" data-minutes="10080">1 hafta</button>
            </div>
            <div class="reminder-custom">
              <input type="number" id="reminder-custom-num" min="1" placeholder="Sayı" />
              <select id="reminder-custom-unit">
                <option value="1">dakika</option>
                <option value="60">saat</option>
                <option value="1440">gün</option>
                <option value="10080">hafta</option>
              </select>
              <button type="button" class="btn-add-reminder" id="reminder-add-custom">+ Ekle</button>
            </div>
            <div class="reminder-chips" id="reminder-chips"></div>
          </div>
        </div>
```

- [ ] **Step 2: `renderer.js`'e state ve yardımcılar ekle** (state bloğuna ve `toLocalInputValue` sonrasına)

State bloğu (`selectedSound` satırından sonra):

```js
let reminderDraft = []
```

Yardımcılar (`toLocalInputValue` tanımından sonra):

```js
function formatMinutesBefore(m) {
  if (m >= 10080 && m % 10080 === 0) return `${m / 10080} hafta önce hatırlat`
  if (m >= 1440 && m % 1440 === 0) return `${m / 1440} gün önce hatırlat`
  if (m >= 60 && m % 60 === 0) return `${m / 60} saat önce hatırlat`
  return `${m} dakika önce hatırlat`
}

function toggleReminderSection() {
  const sec = $('reminder-section')
  const on = sec.style.display !== 'block'
  sec.style.display = on ? 'block' : 'none'
  $('reminder-toggle').classList.toggle('active', on)
}

function addReminder(minutesBefore) {
  const n = Math.round(Number(minutesBefore))
  if (!n || n <= 0) return
  reminderDraft.push({ id: Date.now().toString() + Math.random().toString(36).slice(2, 6), minutesBefore: n })
  renderReminderChips()
}

function removeReminder(id) {
  reminderDraft = reminderDraft.filter((r) => r.id !== id)
  renderReminderChips()
}

function renderReminderChips() {
  const chips = $('reminder-chips')
  chips.innerHTML = ''
  reminderDraft.forEach((r) => {
    const chip = document.createElement('span')
    chip.className = 'reminder-chip'
    chip.textContent = formatMinutesBefore(r.minutesBefore)
    const x = document.createElement('button')
    x.className = 'reminder-chip-x'
    x.type = 'button'
    x.textContent = '×'
    x.addEventListener('click', () => removeReminder(r.id))
    chip.appendChild(x)
    chips.appendChild(chip)
  })
}
```

- [ ] **Step 3: `openModal`'a reminderDraft yüklemesi ekle**

`openModal` içinde, `$('event-note').value = ...` satırından sonra:

```js
  reminderDraft = e ? (e.reminders || []).map((r) => ({ id: r.id, minutesBefore: r.minutesBefore })) : []
  renderReminderChips()
  $('reminder-section').style.display = 'none'
  $('reminder-toggle').classList.remove('active')
```

- [ ] **Step 4: `saveEvent`'a reminders bağla**

Düzenleme dalında (`events[idx].notified = false` satırından sonra):

```js
      events[idx].reminders = reminderDraft.map((r) => ({
        ...r,
        fired: (events[idx].reminders || []).find((p) => p.id === r.id)?.fired || false
      }))
```

Yeni etkinlik dalında (`createdAt` satırından sonra):

```js
      reminders: reminderDraft.map((r) => ({ ...r, fired: false }))
```

- [ ] **Step 5: `DOMContentLoaded`'e olay dinleyicileri ekle** (`modal-save` listener'ından sonra)

```js
  $('reminder-toggle').addEventListener('click', toggleReminderSection)
  document.querySelectorAll('.preset-btn').forEach((btn) => {
    btn.addEventListener('click', () => addReminder(Number(btn.dataset.minutes)))
  })
  $('reminder-add-custom').addEventListener('click', () => {
    const num = Number($('reminder-custom-num').value)
    const unit = Number($('reminder-custom-unit').value)
    if (!num || num <= 0) { showToast('Süre girmelisin'); return }
    addReminder(num * unit)
    $('reminder-custom-num').value = ''
  })
```

- [ ] **Step 6: `styles.css`'e chip/preset stillerini ekle** (dosya sonuna)

```css
.btn-reminder-toggle {
  width: 100%;
  padding: 10px;
  border: 1px dashed rgba(255, 255, 255, 0.3);
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.04);
  color: #fff;
  cursor: pointer;
  font-size: 13px;
}

.btn-reminder-toggle.active {
  border-style: solid;
  border-color: #7c4dff;
  background: rgba(124, 77, 255, 0.15);
}

.reminder-section {
  margin-top: 10px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.reminder-presets {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.preset-btn {
  padding: 6px 12px;
  border: 1px solid rgba(255, 255, 255, 0.2);
  border-radius: 20px;
  background: rgba(255, 255, 255, 0.06);
  color: #fff;
  cursor: pointer;
  font-size: 12px;
}

.preset-btn:hover {
  background: rgba(124, 77, 255, 0.3);
}

.reminder-custom {
  display: flex;
  gap: 6px;
}

.reminder-custom input,
.reminder-custom select {
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(255, 255, 255, 0.2);
  border-radius: 8px;
  color: #fff;
  padding: 8px;
  font-size: 13px;
}

.btn-add-reminder {
  padding: 8px 14px;
  border: none;
  border-radius: 8px;
  background: #7c4dff;
  color: #fff;
  cursor: pointer;
  font-size: 13px;
}

.reminder-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.reminder-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  border-radius: 20px;
  background: rgba(124, 77, 255, 0.25);
  color: #fff;
  font-size: 12px;
}

.reminder-chip-x {
  border: none;
  background: transparent;
  color: rgba(255, 255, 255, 0.7);
  cursor: pointer;
  font-size: 14px;
  padding: 0;
}

.reminder-chip-x:hover {
  color: #ff6b6b;
}
```

- [ ] **Step 7: Sözdizimini doğrula**

Run: `node --check renderer.js`
Expected: çıktı yok (başarı)

- [ ] **Step 8: `npm test` koş, mevcut testlerin bozulmadığını gör**

Run: `npm test`
Expected: 28 test PASS

- [ ] **Step 9: Commit**

```bash
git add index.html renderer.js styles.css
git commit -m "feat: form hatırlatıcı bölümü + chip listesi"
```

---

### Task 8: Ayarlar — ikinci ses listesi (Hatırlatıcı Sesi)

**Files:**
- Modify: `index.html` (settings modal)
- Modify: `renderer.js` (REMINDER_SOUNDS, playSound, buildReminderSoundList, openSettings, saveSettings)
- Modify: `styles.css` (yok — mevcut `sound-item` stilleri yeniden kullanılır)

**Interfaces:**
- Consumes: Task 3'ten `sounds/tik.wav|bip.wav|zil.wav`; Task 1'den `settings.reminderSound`
- Produces: `renderer.js` durumu `selectedReminderSound`; `saveSettings` `settings.reminderSound` yazar

- [ ] **Step 1: `index.html`'e ikinci ses listesini ekle** (settings modal-body, `sound-list` div'inden sonra)

```html
        <p class="settings-hint">Hatırlatıcı zamanı geldiğinde çalacak ses.</p>
        <div class="sound-list" id="reminder-sound-list"></div>
```

- [ ] **Step 2: `renderer.js`'e `REMINDER_SOUNDS` ekle** (`SOUNDS` tanımından sonra)

```js
const REMINDER_SOUNDS = [
  { id: 'tik', name: 'Klasik Tik', desc: 'Tik-tak sesi', file: 'sounds/tik.wav' },
  { id: 'bip', name: 'Dijital Bip', desc: 'Kısa dijital bip', file: 'sounds/bip.wav' },
  { id: 'zil', name: 'Zil / Çıngırak', desc: 'Çan çıngırağı', file: 'sounds/zil.wav' }
]
```

State bloğuna (`reminderDraft` satırından sonra):

```js
let selectedReminderSound = 'tik'
```

- [ ] **Step 3: `playSound`'u iki listeyi de arayacak şekilde güncelle**

```js
function playSound(soundId) {
  const s = SOUNDS.find((x) => x.id === soundId) || REMINDER_SOUNDS.find((x) => x.id === soundId)
  if (!s) return
  if (audioEl) { audioEl.pause(); audioEl = null }
  audioEl = new Audio(s.file)
  audioEl.volume = 0.9
  audioEl.play().catch(() => {})
}
```

- [ ] **Step 4: `buildReminderSoundList` ekle** (`buildSoundList` tanımından sonra)

```js
function buildReminderSoundList() {
  const list = $('reminder-sound-list')
  list.innerHTML = ''
  REMINDER_SOUNDS.forEach((s) => {
    const item = document.createElement('div')
    item.className = 'sound-item' + (s.id === selectedReminderSound ? ' selected' : '')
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
      selectedReminderSound = s.id
      buildReminderSoundList()
    })
    list.appendChild(item)
  })
}
```

- [ ] **Step 5: `openSettings` / `saveSettings`'i güncelle**

`openSettings` içinde, `buildSoundList()` çağrısından sonra:

```js
  selectedReminderSound = settings.reminderSound || 'tik'
  buildReminderSoundList()
```

`saveSettings` içinde, `settings.sound = selectedSound` satırından sonra:

```js
  settings.reminderSound = selectedReminderSound
```

- [ ] **Step 6: Sözdizimini doğrula**

Run: `node --check renderer.js`
Expected: çıktı yok (başarı)

- [ ] **Step 7: Commit**

```bash
git add index.html renderer.js
git commit -m "feat: ayarlara hatırlatıcı sesi listesi + önizleme"
```

---

### Task 9: Saniye göstergesi + 1 sn'lik hafif güncelleyici

**Files:**
- Modify: `renderer.js` (render, updateCountdownBadges, DOMContentLoaded interval)

**Interfaces:**
- Consumes: Task 2'den `getTimeLeft`'in yeni `seconds` çıktısı
- Produces: `updateCountdownBadges()` — kart rozetlerini yerinde günceller (tam render değil)

- [ ] **Step 1: `render()` içinde karta `data-id` ekle**

`render()` içinde, `card.style.animationDelay` satırından sonra:

```js
    card.dataset.id = e.id
```

- [ ] **Step 2: `updateCountdownBadges` ekle** (`updateTicker` tanımından sonra)

```js
function updateCountdownBadges() {
  document.querySelectorAll('.card[data-id]').forEach((cardEl) => {
    const e = events.find((x) => x.id === cardEl.dataset.id)
    if (!e || e.completed) return
    const tl = getTimeLeft(e.date)
    if (tl.status === 'past') return
    const badge = cardEl.querySelector('.countdown-badge')
    badge.className = `countdown-badge ${tl.status}`
    badge.textContent = `⏳ ${tl.text}`
  })
}
```

- [ ] **Step 3: 60 sn'lik tam render'ı 1 sn'lik hafif güncelleyiciyle değiştir** (`DOMContentLoaded` içinde)

`setInterval(render, 60000)` satırını değiştir:

```js
    setInterval(() => {
      updateTicker()
      updateCountdownBadges()
    }, 1000)
```

- [ ] **Step 4: Sözdizimini doğrula**

Run: `node --check renderer.js`
Expected: çıktı yok (başarı)

- [ ] **Step 5: `npm test` koş, mevcut testlerin bozulmadığını gör**

Run: `npm test`
Expected: 28 test PASS

- [ ] **Step 6: Commit**

```bash
git add renderer.js
git commit -m "feat: canlı saniye göstergesi (1 sn hafif güncelleyici)"
```

---

## Faz E — Paketleme

### Task 10: Sürüm 1.2.0 + `npm run dist` + README

**Files:**
- Modify: `package.json` (version, build.files)
- Modify: `README.md`
- Test: `dist/` (üretilen)

**Interfaces:**
- Consumes: tüm önceki task'ların dosyaları (özellikle `reminder.html`, `reminder-renderer.js`)

- [ ] **Step 1: `package.json`'ı güncelle**

`version` → `1.2.0`. `build.files` dizisine ekle:

```json
      "reminder.html",
      "reminder-renderer.js",
```

- [ ] **Step 2: `README.md`'yi güncelle**

Özellikler listesine ekle (mevcut `- 🔄 Otomatik güncelleme` satırından sonra):

```markdown
- ⏱️ Canlı geri sayımda saniye göstergesi
- 🔔 Etkinlik başına birden fazla hatırlatıcı (native bildirim + uygulama içi pencere + ses)
- 🔊 3 hatırlatıcı sesi (klasik tik, dijital bip, zil) — ayarlardan seçilir
- ⏳ Hatırlatıcı penceresi 15 sn sonra otomatik kapanır
```

Sürüm satırını güncelle:

```markdown
v1.2.0
```

- [ ] **Step 3: `npm test` koş, tüm testlerin geçtiğini gör**

Run: `npm test`
Expected: 28 test PASS, 0 fail

- [ ] **Step 4: Kurulumcu üret**

Run: `npm run dist`
Expected: `dist/ReminderForAll Setup 1.2.0.exe` üretilir

- [ ] **Step 5: Kabul kriterlerini gözden geçir** (spec'in Kabul Kriterleri 1-9)

`npm test` geçer; `node --check` tüm JS'lerde temiz; `npm start` manuel doğrulama: etkinlik gir → 10 sn önce hatırlatıcı kur → tetiklenme, pencere, ses, 15 sn kapanma; tarih değiştirince kayma; açılışta geç atlama.

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json README.md
git commit -m "release: v1.2.0 (hatırlatıcılar, saniye, tik sesleri)"
```

---

## Self-Review Sonucu

- **Spec kapsamı:** 1-11 tüm kapsam kararları task'lara dağıtıldı (saniye→Task 2/9, hatırlatıcılar→Task 1/4/5/6/7, tik sesleri→Task 3/8, bildirim+15sn→Task 5/6, düzenleme kayması→süre bazlı saklama + Task 7 fired koruması, geç atlama→Task 6). Faz A-E spec'teki uygulama sırasıyla birebir.
- **Placeholder taraması:** tüm kod adımları tam kod içerir; TBD/yaklaşık ifade yok.
- **Tip tutarlılığı:** `getTimeLeft` her yerde `{ status, text, days, hours, minutes, seconds }`; `validateData` her yerde `reminders` korur; `getDueReminders` her yerde `{ event, reminder }` döner; `formatReminderCountdown` her yerde "X kaldı" biçimi üretir; `showReminderWindow` payload'ı `{ title, countdown, sound }`.