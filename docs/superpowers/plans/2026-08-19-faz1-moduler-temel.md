# Faz 1: Modüler Temel + Testler Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Saf mantığı `renderer.js` ve `main.js`'ten ayrı, test edilebilir modüllere taşımak ve birim testlerle korumak.

**Architecture:** Electron renderer'ı `nodeIntegration` kapalı olduğundan paylaşılan modüller çift-ortam deseni kullanır (tarayıcıda `window.Countdown`, Node'da `require`). Veri katmanı Electron API'lerinden bağımsızlaştırılır (dosya yolu parametre alır). Testler Node'un yerleşik `node:test` aracıyla sıfır bağımlılıkla koşar.

**Tech Stack:** Node.js (yerleşik `node:test`, `node:assert`), Electron (mevcut), zlib (ikon PNG üretimi).

**Spec:** `docs/superpowers/specs/2026-08-19-reminderforall-v1.1-design.md` (Bölüm 1)

## Global Constraints

- Node sürümü: Electron 33'ün Node'u (20.x) ile uyumlu — `node:test` mevcut.
- Dış bağımlılık eklenmez (test/ikon için).
- `src/countdown.js` davranışı, mevcut `renderer.js` implementasyonuyla birebir aynı olmalı.
- `src/storage.js` içinde `require('electron')` yok — Electron'a bağımlılık `main.js`'te kalır.
- Üretilen ikon dosyaları `build/` altına yazılır ve commit'lenir (Faz 3'te gerekli).

---

### Task 1: `src/storage.js` + birim testler

**Files:**
- Create: `src/storage.js`
- Create: `test/storage.test.js`
- Modify: `package.json` (test script ekle)

**Interfaces:**
- Consumes: yok
- Produces:
  - `readData(filePath) -> { events: Array, settings: Object }`
  - `writeData(filePath, data) -> void`
  - `validateData(data) -> { events: Array, settings: Object }`
  - `migrate(oldPath, newPath) -> void`

- [ ] **Step 1: `package.json`'a test script ekle**

`scripts` bloğunu güncelle:

```json
  "scripts": {
    "start": "node start.js",
    "test": "node --test test/"
  },
```

- [ ] **Step 2: Failing testleri yaz** (`test/storage.test.js`)

```js
const test = require('node:test')
const assert = require('node:assert')
const fs = require('fs')
const os = require('os')
const path = require('path')
const { readData, writeData, validateData, migrate } = require('../src/storage')

function tmpDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'rfa-'))
}

test('readData returns defaults when file missing', () => {
  const dir = tmpDir()
  const data = readData(path.join(dir, 'nope.json'))
  assert.deepStrictEqual(data, { events: [], settings: { sound: 'chime' } })
})

test('readData returns defaults on invalid JSON', () => {
  const dir = tmpDir()
  const file = path.join(dir, 'x.json')
  fs.writeFileSync(file, 'not json{')
  const data = readData(file)
  assert.deepStrictEqual(data, { events: [], settings: { sound: 'chime' } })
})

test('writeData then readData roundtrips', () => {
  const dir = tmpDir()
  const file = path.join(dir, 'x.json')
  const payload = {
    events: [{ id: '1', title: 'Test', date: '2026-01-01T10:00', color: '#fff' }],
    settings: { sound: 'pop' }
  }
  writeData(file, payload)
  assert.deepStrictEqual(readData(file), payload)
})

test('readData wraps old array format', () => {
  const dir = tmpDir()
  const file = path.join(dir, 'x.json')
  const evs = [{ id: '1', title: 'Eski', date: '2026-01-01T10:00', color: '#fff' }]
  fs.writeFileSync(file, JSON.stringify(evs))
  const data = readData(file)
  assert.deepStrictEqual(data.events, evs)
  assert.deepStrictEqual(data.settings, { sound: 'chime' })
})

test('migrate copies only when target missing', () => {
  const dir = tmpDir()
  const oldPath = path.join(dir, 'old.json')
  const newPath = path.join(dir, 'new.json')
  fs.writeFileSync(oldPath, '{"events":[]}')
  migrate(oldPath, newPath)
  assert.ok(fs.existsSync(newPath))
  const first = fs.readFileSync(newPath, 'utf-8')
  fs.writeFileSync(newPath, '{"events":[]}')
  migrate(oldPath, newPath)
  assert.strictEqual(fs.readFileSync(newPath, 'utf-8'), first)
})

test('validateData filters malformed events', () => {
  const data = {
    events: [
      { id: '1', title: 'İyi', date: '2026-01-01T10:00', color: '#fff' },
      { id: '2', date: '2026-01-01T10:00', color: '#fff' },
      { id: '3', title: '', date: '2026-01-01T10:00', color: '#fff' },
      null
    ],
    settings: {}
  }
  const out = validateData(data)
  assert.strictEqual(out.events.length, 1)
  assert.strictEqual(out.events[0].id, '1')
  assert.deepStrictEqual(out.settings, { sound: 'chime' })
})
```

- [ ] **Step 3: Testleri koş, FAIL olduğunu gör**

Run: `npm test`
Expected: `Error: Cannot find module '../src/storage'`

- [ ] **Step 4: `src/storage.js`'i yaz**

```js
const fs = require('fs')
const path = require('path')

function getDefaultSettings() {
  return { sound: 'chime' }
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

function validateData(data) {
  const events = Array.isArray(data.events) ? data.events : []
  const valid = events.filter(
    (e) => e && typeof e.title === 'string' && e.title.trim() !== '' && e.date && e.color
  )
  return { events: valid, settings: { ...getDefaultSettings(), ...(data.settings || {}) } }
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
Expected: 6 test PASS

- [ ] **Step 6: Commit**

```bash
git add package.json src/storage.js test/storage.test.js
git commit -m "feat: veri katmanını storage modülüne ayır + testler"
```

---

### Task 2: `src/countdown.js` + birim testler

**Files:**
- Create: `src/countdown.js`
- Create: `test/countdown.test.js`

**Interfaces:**
- Consumes: yok
- Produces:
  - `getTimeLeft(dateStr) -> { status: 'past'|'soon'|'future', text, days, hours }`
  - `formatDate(iso) -> string`
  - `getStatus(e) -> 'done'|'past'|'future'`
  - Tarayıcıda global `window.Countdown.{getTimeLeft,formatDate,getStatus}`

- [ ] **Step 1: Failing testleri yaz** (`test/countdown.test.js`)

```js
const test = require('node:test')
const assert = require('node:assert')
const { getTimeLeft, formatDate, getStatus } = require('../src/countdown')

test('getTimeLeft marks past events', () => {
  const past = new Date(Date.now() - 60 * 60 * 1000).toISOString()
  const r = getTimeLeft(past)
  assert.strictEqual(r.status, 'past')
  assert.strictEqual(r.text, 'Geçti')
})

test('getTimeLeft shows days for future beyond 3 days', () => {
  const fut = new Date(Date.now() + 5 * 24 * 3600 * 1000).toISOString()
  const r = getTimeLeft(fut)
  assert.strictEqual(r.status, 'future')
  assert.ok(r.text.includes('gün'))
})

test('getTimeLeft shows hours for same day', () => {
  const fut = new Date(Date.now() + 2 * 3600 * 1000).toISOString()
  const r = getTimeLeft(fut)
  assert.strictEqual(r.status, 'soon')
  assert.ok(r.text.includes('saat'))
})

test('getTimeLeft shows minutes under an hour', () => {
  const fut = new Date(Date.now() + 30 * 60 * 1000).toISOString()
  const r = getTimeLeft(fut)
  assert.ok(r.text.includes('dakika'))
})

test('formatDate includes the year', () => {
  const s = formatDate('2026-12-24T18:00:00')
  assert.ok(s.includes('2026'))
})

test('getStatus distinguishes done/past/future', () => {
  assert.strictEqual(getStatus({ completed: true, date: '2099-01-01T00:00:00' }), 'done')
  assert.strictEqual(getStatus({ completed: false, date: new Date(Date.now() - 1000).toISOString() }), 'past')
  assert.strictEqual(getStatus({ completed: false, date: new Date(Date.now() + 1000).toISOString() }), 'future')
})
```

- [ ] **Step 2: Testleri koş, FAIL olduğunu gör**

Run: `npm test`
Expected: `Error: Cannot find module '../src/countdown'`

- [ ] **Step 3: `src/countdown.js`'i yaz** (çift-ortam deseni, davranış mevcut `renderer.js`'ten birebir taşınır)

```js
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory()
  } else {
    root.Countdown = factory()
  }
})(typeof self !== 'undefined' ? self : this, function () {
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
    if (days > 0) text = `${days} gün ${hours} saat kaldı`
    else if (hours > 0) text = `${hours} saat ${minutes} dakika kaldı`
    else text = `${minutes} dakika kaldı`

    const status = days <= 3 ? 'soon' : 'future'
    return { status, text, days, hours }
  }

  function formatDate(iso) {
    const d = new Date(iso)
    return d.toLocaleDateString('tr-TR', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
  }

  function getStatus(e) {
    if (e.completed) return 'done'
    const target = new Date(e.date)
    return target < new Date() ? 'past' : 'future'
  }

  return { getTimeLeft, formatDate, getStatus }
})
```

- [ ] **Step 4: Testleri koş, PASS olduğunu gör**

Run: `npm test`
Expected: 12 test PASS (6 yeni + 6 önceki)

- [ ] **Step 5: Commit**

```bash
git add src/countdown.js test/countdown.test.js
git commit -m "feat: geri sayım/tarih mantığını countdown modülüne taşı + testler"
```

---

### Task 3: `src/constants.js` (renk listesi) — paylaşılan kaynak

**Files:**
- Create: `src/constants.js`

**Interfaces:**
- Consumes: yok
- Produces: `window.Constants.COLORS` (tarayıcı) ve `require('./src/constants').COLORS` (Node)

- [ ] **Step 1: `src/constants.js`'i yaz**

```js
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory()
  } else {
    root.Constants = factory()
  }
})(typeof self !== 'undefined' ? self : this, function () {
  const COLORS = ['#ff6b6b', '#ffa502', '#ffd93d', '#2ed573', '#1e90ff', '#a55eea', '#ff7feb', '#778ca3']
  return { COLORS }
})
```

- [ ] **Step 2: Doğrulama**

Run: `node -e "const { COLORS } = require('./src/constants'); console.log(COLORS.length)"`
Expected: `8`

- [ ] **Step 3: Commit**

```bash
git add src/constants.js
git commit -m "feat: paylaşılan renk sabitleri"
```

---

### Task 4: `renderer.js` + `index.html` refactor — countdown modülünü kullan

**Files:**
- Modify: `index.html` (script etiketleri)
- Modify: `renderer.js` (fonksiyonları sil, `window.Countdown`/`window.Constants` kullan)

**Interfaces:**
- Consumes: `window.Countdown.getTimeLeft|formatDate|getStatus`, `window.Constants.COLORS` (Task 2/3'ten)
- Produces: yok (davranış değişmez)

- [ ] **Step 1: `index.html`'e script etiketlerini ekle** (renderer.js'ten ÖNCE)

```html
  <script src="src/constants.js"></script>
  <script src="src/countdown.js"></script>
  <script src="renderer.js"></script>
```

- [ ] **Step 2: `renderer.js`'te destructure ekle**

Dosyanın en üstüne, `$` tanımından önce:

```js
const { getTimeLeft, formatDate, getStatus } = window.Countdown
```

- [ ] **Step 3: `colors` tanımını değiştir**

```js
const colors = window.Constants.COLORS
```

- [ ] **Step 4: `renderer.js`'ten kaldırılan fonksiyonları sil**

`formatDate`, `getTimeLeft`, `getStatus` fonksiyon tanımlarının tamamını (satırlar: mevcut `formatDate` tanımından `getStatus` tanımının sonuna kadar) sil.

- [ ] **Step 5: `npm test` koş, PASS olduğunu gör**

Run: `npm test`
Expected: 12 test PASS (modül seviyesi etkilenmedi)

- [ ] **Step 6: El ile doğrula** (renderer hâlâ çalışıyor)

Run: `npm start` ve uygulamayı aç; ana pencerede hata yok, etkinlik ekleme/silme çalışıyor. (Görsel doğrulama; kod tarafında `renderer.js`'in `getTimeLeft` vb. çağrıları artık `window.Countdown` üzerinden çözülüyor.)

- [ ] **Step 7: Commit**

```bash
git add index.html renderer.js
git commit -m "refactor: renderer countdown/constants modüllerini kullanır"
```

---

### Task 5: `main.js` refactor — storage modülünü kullan

**Files:**
- Modify: `main.js`

**Interfaces:**
- Consumes: `readData(filePath)`, `writeData(filePath, data)`, `validateData(data)`, `migrate(oldPath, newPath)` (Task 1'den)
- Produces: `getDataFile()`, `getOldDataFile()` — main'de kalır

- [ ] **Step 1: import'ları değiştir** (`main.js`)

`fs` require'ını kaldır, storage'ı ekle:

```js
const { app, BrowserWindow, ipcMain } = require('electron')
const path = require('path')
const { readData, writeData, validateData, migrate } = require('./src/storage')
```

- [ ] **Step 2: `getDefaultSettings` fonksiyonunu sil**

Mevcut `getDefaultSettings()` tanımını (main.js) kaldır — artık `storage.js`'te.

- [ ] **Step 3: `migrateOldData`, `readData`, `writeData` fonksiyonlarını sadeleştir**

```js
function migrateOldData() {
  migrate(getOldDataFile(), getDataFile())
}
```

`readData` ve `writeData` fonksiyon tanımlarını `main.js`'ten tamamen kaldır.

- [ ] **Step 4: IPC handler'ları güncelle**

```js
ipcMain.handle('load-data', () => readData(getDataFile()))
ipcMain.handle('save-data', (_event, data) => {
  writeData(getDataFile(), validateData(data))
  return true
})
```

- [ ] **Step 5: Sözdizimini doğrula**

Run: `node --check main.js`
Expected: çıktı yok (başarı)

- [ ] **Step 6: `npm test` koş, PASS olduğunu gör**

Run: `npm test`
Expected: 12 test PASS

- [ ] **Step 7: Commit**

```bash
git add main.js
git commit -m "refactor: main process storage modülünü kullanır"
```

---

### Task 6: `scripts/generate-icon.js` + ikon üretimi

**Files:**
- Create: `scripts/generate-icon.js`
- Create: `build/icon.png` (512x512, üretilen)
- Create: `build/tray-icon.png` (32x32, üretilen)

**Interfaces:**
- Consumes: yok
- Produces: `build/icon.png`, `build/tray-icon.png` (Faz 2/3'te kullanılır)

- [ ] **Step 1: `scripts/generate-icon.js`'i yaz**

```js
const fs = require('fs')
const path = require('path')
const zlib = require('zlib')

const outDir = path.join(__dirname, '..', 'build')

function crc32(buf) {
  let table = crc32.table
  if (!table) {
    table = crc32.table = new Int32Array(256)
    for (let n = 0; n < 256; n++) {
      let c = n
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
      table[n] = c
    }
  }
  let crc = -1
  for (let i = 0; i < buf.length; i++) crc = table[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8)
  return (crc ^ -1) >>> 0
}

function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const typeBuf = Buffer.from(type, 'ascii')
  const crcBuf = Buffer.alloc(4)
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])))
  return Buffer.concat([len, typeBuf, data, crcBuf])
}

function writePng(file, width, height, rgba) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  ihdr[10] = 0
  ihdr[11] = 0
  ihdr[12] = 0
  const raw = Buffer.alloc(height * (1 + width * 4))
  for (let y = 0; y < height; y++) {
    raw[y * (1 + width * 4)] = 0
    rgba.copy(raw, y * (1 + width * 4) + 1, y * width * 4, (y + 1) * width * 4)
  }
  const idat = zlib.deflateSync(raw)
  fs.writeFileSync(file, Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]))
}

function inRoundedRect(x, y, rx, ry, rw, rh, radius) {
  if (x < rx || x >= rx + rw || y < ry || y >= ry + rh) return false
  const dx = Math.max(rx + radius - x, x - (rx + rw - 1 - radius), 0)
  const dy = Math.max(ry + radius - y, y - (ry + rh - 1 - radius), 0)
  return dx * dx + dy * dy <= radius * radius
}

function drawIcon(size, file) {
  const buf = Buffer.alloc(size * size * 4)
  const bodyW = Math.round(size * 0.78)
  const bodyH = Math.round(size * 0.72)
  const bodyX = Math.round((size - bodyW) / 2)
  const bodyY = Math.round(size * 0.2)
  const headerH = Math.round(bodyH * 0.24)
  const radius = Math.round(size * 0.07)
  const ringW = Math.max(4, Math.round(size * 0.05))
  const ringH = Math.round(size * 0.14)
  const ringY = bodyY - Math.round(size * 0.05)
  const ringX1 = Math.round(size * 0.32)
  const ringX2 = Math.round(size * 0.61)

  const set = (x, y, r, g, b, a) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return
    const i = (y * size + x) * 4
    buf[i] = r
    buf[i + 1] = g
    buf[i + 2] = b
    buf[i + 3] = a
  }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (inRoundedRect(x, y, bodyX, bodyY, bodyW, bodyH, radius)) {
        if (y < bodyY + headerH) set(x, y, 255, 107, 107, 255)
        else set(x, y, 124, 77, 255, 255)
      }
    }
  }
  for (let y = ringY; y < ringY + ringH; y++) {
    for (let x = ringX1; x < ringX1 + ringW; x++) set(x, y, 255, 217, 61, 255)
    for (let x = ringX2; x < ringX2 + ringW; x++) set(x, y, 255, 217, 61, 255)
  }
  writePng(file, size, size, buf)
}

if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true })
drawIcon(512, path.join(outDir, 'icon.png'))
drawIcon(32, path.join(outDir, 'tray-icon.png'))
console.log('İkonlar üretildi: build/icon.png, build/tray-icon.png')
```

- [ ] **Step 2: Script'i çalıştır**

Run: `node scripts/generate-icon.js`
Expected: `İkonlar üretildi: build/icon.png, build/tray-icon.png`

- [ ] **Step 3: Dosyaları doğrula** (PNG imzası)

Run: `node -e "const fs=require('fs'); for (const f of ['build/icon.png','build/tray-icon.png']) { const b=fs.readFileSync(f); const sig=[0x89,0x50,0x4e,0x47].every((v,i)=>b[i]===v); console.log(f, sig ? 'OK' : 'BOZUK', b.length, 'bayt') }"`
Expected: her iki dosya `OK`

- [ ] **Step 4: Commit**

```bash
git add scripts/generate-icon.js build/icon.png build/tray-icon.png
git commit -m "feat: ikon üretim scripti + build ikonları"
```

---

### Task 7: Final doğrulama

**Files:**
- Test: `test/*` (mevcut)

- [ ] **Step 1: Tüm testleri koş**

Run: `npm test`
Expected: 12 test PASS, 0 fail

- [ ] **Step 2: Uygulamanın başladığını doğrula**

Run: `npm start`
Expected: Uygulama açılır, ana pencere hatasız çalışır. Kapatınca süreç sonlanır.

- [ ] **Step 3: Kabul kriteri 1-2, 7'yi onayla**

Faz 1 spec kabul kriterleri: `npm test` geçer; etkinlik CRUD çalışır; bozuk veri deneyimi bozmaz.