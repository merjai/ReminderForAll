# Faz 2: Tray + Hızlı Ekleme Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Sistem tepsisi (tray) menüsü ve çerçevesiz hızlı etkinlik ekleme popup'ı eklemek; pencere kapatılınca uygulamanın tepsiye küçülmesini sağlamak.

**Architecture:** Tray, main process'te oluşturulur ve menü öğeleri ana pencereyi gösterir, popup'ı açar, ses ayarlarını tetikler veya uygulamadan çıkar. Hızlı ekleme popup'ı ayrı bir çerçevesiz `BrowserWindow`'dur; kaydetme, main process'teki `quick-add` IPC handler'ı üzerinden tek noktadan yazılır ve `data-changed` sinyali ana pencereyi yeniler. Tüm yazmalar main process'ten geçer.

**Tech Stack:** Electron (`Tray`, `Menu`, `BrowserWindow`, `ipcMain`), mevcut HTML/CSS/JS, `src/storage.js` ve `src/constants.js` (Faz 1'den).

**Spec:** `docs/superpowers/specs/2026-08-19-reminderforall-v1.1-design.md` (Bölüm 2)

## Global Constraints

- Tüm yazmalar tek noktadan (main process) geçer; renderer asla doğrudan dosya yazmaz.
- Tek örnek kilidi korunur; `second-instance` ana pencereyi gösterir.
- "Sesi Değiştir" mekanizması: main `open-settings` gönderir, renderer modalı açar.
- Yeni etkinlik alan şeması `saveEvent` ile aynı: `id`, `title`, `date`, `note`, `color`, `completed: false`, `notified: false`, `createdAt`.
- Popup ~400x520, çerçevesiz, always-on-top, ESC ile kapanır.

---

### Task 1: `preload.js` — yeni IPC API'leri

**Files:**
- Modify: `preload.js`

**Interfaces:**
- Consumes: yok
- Produces:
  - `window.ajandaAPI.quickAdd(event) -> Promise<{ ok: boolean, id?: string }>`
  - `window.ajandaAPI.onDataChanged(callback) -> void`
  - `window.ajandaAPI.onOpenSettings(callback) -> void`

- [ ] **Step 1: `preload.js`'i güncelle**

```js
const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('ajandaAPI', {
  loadData: () => ipcRenderer.invoke('load-data'),
  saveData: (data) => ipcRenderer.invoke('save-data', data),
  quickAdd: (event) => ipcRenderer.invoke('quick-add', event),
  onDataChanged: (callback) => ipcRenderer.on('data-changed', () => callback()),
  onOpenSettings: (callback) => ipcRenderer.on('open-settings', () => callback())
})
```

- [ ] **Step 2: Doğrula** — `node --check preload.js` çıktısı boş olmalı

Run: `node --check preload.js`

- [ ] **Step 3: Commit**

```bash
git add preload.js
git commit -m "feat: quick-add/data-changed/open-settings IPC API'leri"
```

---

### Task 2: `main.js` — tray oluşturma + pencere davranışı

**Files:**
- Modify: `main.js`

**Interfaces:**
- Consumes: `build/tray-icon.png` (Faz 1 Task 6), `readData`/`writeData`/`validateData` (Faz 1), `getDataFile()`
- Produces:
  - `showMainWindow() -> void`
  - `openQuickAdd() -> void` (Task 3'te popup'ı oluşturur)
  - `app.isQuitting` bayrağı

- [ ] **Step 1: import'lara `Tray`, `Menu` ekle**

```js
const { app, BrowserWindow, ipcMain, Tray, Menu } = require('electron')
```

- [ ] **Step 2: `app.isQuitting` bayrağı + pencere kapatma davranışı**

`createWindow` içinde, pencere oluşturulduktan sonra `close` olayını bağla:

```js
  mainWindow.on('close', (e) => {
    if (!app.isQuitting) {
      e.preventDefault()
      mainWindow.hide()
    }
  })
```

- [ ] **Step 3: `window-all-closed` davranışını değiştir**

```js
  app.on('window-all-closed', () => {
    if (app.isQuitting) app.quit()
  })
```

- [ ] **Step 4: `second-instance`'ı `showMainWindow` kullanacak şekilde güncelle**

```js
  app.on('second-instance', () => {
    showMainWindow()
  })
```

- [ ] **Step 5: `showMainWindow` ve tray'i oluşturan fonksiyonları ekle**

```js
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
          mainWindow.webContents.send('open-settings')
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
```

- [ ] **Step 6: Değişkeni tanımla ve `app.whenReady`'de tray'i oluştur**

Değişken tanımı (main.js üst kısmında):

```js
let tray = null
```

`app.whenReady()` içinde `createWindow()` çağrısından sonra:

```js
    createTray()
```

- [ ] **Step 7: `mainWindow.webContents.send('open-settings')` için pencere null olabilir**

"Sesi Değiştir" handler'ında `showMainWindow()` çağrıldıktan sonra `mainWindow` tanımlı olur; yine de güvenlik için handler içinde kontrol ekle:

```js
        click: () => {
          showMainWindow()
          if (mainWindow) mainWindow.webContents.send('open-settings')
        }
```

- [ ] **Step 8: Doğrula** — `node --check main.js` çıktısı boş olmalı

Run: `node --check main.js`

- [ ] **Step 9: Commit**

```bash
git add main.js
git commit -m "feat: tray menüsü + pencereyi tepsiye küçültme"
```

---

### Task 3: `main.js` — hızlı ekleme popup'ı + `quick-add` IPC

**Files:**
- Modify: `main.js`

**Interfaces:**
- Consumes: `quick-add.html`, `quick-add-renderer.js` (Task 4), `COLORS` (Faz 1 Task 3)
- Produces:
  - `openQuickAdd() -> void`
  - IPC `quick-add` handler: `({ title, date, note, color }) -> { ok: boolean, id?: string }`

- [ ] **Step 1: `COLORS` import'u ekle**

```js
const { COLORS } = require('./src/constants')
```

- [ ] **Step 2: `quickAddWindow` değişkeni + `openQuickAdd` fonksiyonu**

```js
let quickAddWindow = null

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
```

- [ ] **Step 3: `quick-add` IPC handler'ı ekle**

```js
ipcMain.handle('quick-add', (_event, event) => {
  const title = String(event.title || '').trim()
  const date = String(event.date || '')
  if (!title || !date) return { ok: false }

  const data = validateData(readData(getDataFile()))
  data.events.push({
    id: Date.now().toString(),
    title,
    date,
    note: String(event.note || '').trim(),
    color: event.color || COLORS[0],
    completed: false,
    notified: false,
    createdAt: new Date().toISOString()
  })
  writeData(getDataFile(), data)

  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('data-changed')
  }
  return { ok: true, id: data.events[data.events.length - 1].id }
})
```

- [ ] **Step 4: Doğrula** — `node --check main.js` çıktısı boş olmalı

Run: `node --check main.js`

- [ ] **Step 5: Commit**

```bash
git add main.js
git commit -m "feat: hızlı ekleme popup penceresi + quick-add IPC"
```

---

### Task 4: `quick-add.html` + `quick-add-renderer.js` + CSS

**Files:**
- Create: `quick-add.html`
- Create: `quick-add-renderer.js`
- Modify: `styles.css` (popup stilleri ekle)

**Interfaces:**
- Consumes: `window.ajandaAPI.quickAdd`, `window.Constants.COLORS` (Faz 1 Task 3)
- Produces: popup penceresi (Task 3 tarafından yüklenir)

- [ ] **Step 1: `quick-add.html`'i yaz**

```html
<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Hızlı Ekle</title>
  <link rel="stylesheet" href="styles.css" />
</head>
<body class="quick-add-window">
  <div class="quick-add">
    <div class="quick-add-header">
      <h3>⚡ Hızlı Ekle</h3>
      <button class="modal-close" id="qa-close">×</button>
    </div>
    <div class="quick-add-body">
      <div class="field">
        <label>Etkinlik Adı</label>
        <input type="text" id="qa-title" placeholder="Örn. Toplantı, doğum günü..." />
      </div>
      <div class="field">
        <label>Tarih ve Saat</label>
        <input type="datetime-local" id="qa-date" />
      </div>
      <div class="field">
        <label>Renk</label>
        <div class="color-picker" id="qa-colors"></div>
      </div>
      <div class="field">
        <label>Not</label>
        <textarea id="qa-note" rows="3" placeholder="Opsiyonel..."></textarea>
      </div>
      <div class="qa-error" id="qa-error"></div>
    </div>
    <div class="modal-footer">
      <button class="btn-cancel" id="qa-cancel">İptal</button>
      <button class="btn-save" id="qa-save">Kaydet</button>
    </div>
  </div>
  <script src="src/constants.js"></script>
  <script src="quick-add-renderer.js"></script>
</body>
</html>
```

- [ ] **Step 2: `quick-add-renderer.js`'i yaz**

```js
let selectedColor = window.Constants.COLORS[0]
const $ = (id) => document.getElementById(id)

function buildColors() {
  const picker = $('qa-colors')
  window.Constants.COLORS.forEach((c) => {
    const btn = document.createElement('button')
    btn.className = 'color-swatch' + (c === selectedColor ? ' selected' : '')
    btn.dataset.color = c
    btn.style.background = c
    btn.addEventListener('click', () => {
      selectedColor = c
      document.querySelectorAll('#qa-colors .color-swatch').forEach((s) => {
        s.classList.toggle('selected', s.dataset.color === c)
      })
    })
    picker.appendChild(btn)
  })
}

function showError(msg) {
  $('qa-error').textContent = msg
}

function closeWindow() {
  window.close()
}

$('qa-close').addEventListener('click', closeWindow)
$('qa-cancel').addEventListener('click', closeWindow)
$('qa-save').addEventListener('click', async () => {
  const title = $('qa-title').value.trim()
  const date = $('qa-date').value
  const note = $('qa-note').value.trim()
  if (!title) { showError('Etkinlik adı gerekli'); return }
  if (!date) { showError('Tarih seçmelisin'); return }
  const result = await window.ajandaAPI.quickAdd({ title, date, note, color: selectedColor })
  if (result && result.ok) window.close()
  else showError('Kaydedilemedi, tekrar dene')
})

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeWindow()
})

buildColors()
$('qa-title').focus()
```

- [ ] **Step 3: `styles.css`'e popup stilleri ekle** (dosyanın sonuna)

```css
/* ---------- Quick Add Window ---------- */
.quick-add-window {
  background: var(--bg-dark);
  border: 1px solid var(--border);
}

.quick-add {
  display: flex;
  flex-direction: column;
  height: 100vh;
}

.quick-add-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 20px;
  background: linear-gradient(135deg, rgba(124, 77, 255, 0.2), rgba(255, 107, 107, 0.12));
  border-bottom: 1px solid var(--border);
}

.quick-add-header h3 {
  font-size: 16px;
}

.quick-add-body {
  flex: 1;
  padding: 18px 20px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  overflow-y: auto;
}

.quick-add-body textarea {
  resize: none;
}

.qa-error {
  color: var(--accent-2);
  font-size: 13px;
  min-height: 18px;
}
```

- [ ] **Step 4: Doğrula** — `node --check quick-add-renderer.js` çıktısı boş olmalı

Run: `node --check quick-add-renderer.js`

- [ ] **Step 5: Commit**

```bash
git add quick-add.html quick-add-renderer.js styles.css
git commit -m "feat: hızlı ekleme popup arayüzü"
```

---

### Task 5: `renderer.js` — `data-changed` ve `open-settings` abonelikleri

**Files:**
- Modify: `renderer.js`

**Interfaces:**
- Consumes: `window.ajandaAPI.onDataChanged`, `window.ajandaAPI.onOpenSettings` (Task 1'den), `openSettings()` (mevcut)
- Produces: yok

- [ ] **Step 1: DOMContentLoaded içinde abonelikleri ekle**

`window.ajandaAPI.loadData().then(...)` bloğunun İÇİNE, `render()` çağrısından sonra:

```js
    window.ajandaAPI.onDataChanged(() => {
      window.ajandaAPI.loadData().then((data) => {
        events = (data && data.events) || []
        settings = (data && data.settings) || { sound: 'chime' }
        render()
      })
    })

    window.ajandaAPI.onOpenSettings(() => openSettings())
```

- [ ] **Step 2: Doğrula** — `node --check renderer.js` çıktısı boş olmalı

Run: `node --check renderer.js`

- [ ] **Step 3: El ile doğrula**

Run: `npm start` → pencereyi kapat → tepsi simgesinde uygulama kalır → "Hızlı Ekle" → etkinlik kaydet → ana pencereyi aç → etkinlik görünür. "Sesi Değiştir" → ses modalı açılır. "Çık" → uygulama kapanır.

- [ ] **Step 4: Commit**

```bash
git add renderer.js
git commit -m "feat: renderer data-changed/open-settings olaylarını dinler"
```

---

### Task 6: Final doğrulama

**Files:**
- Test: `test/*` (mevcut)

- [ ] **Step 1: Tüm testleri koş**

Run: `npm test`
Expected: 12 test PASS

- [ ] **Step 2: `node --check` tüm JS dosyaları**

Run: `node --check main.js; node --check preload.js; node --check renderer.js; node --check quick-add-renderer.js`
Expected: tümü boş çıktı

- [ ] **Step 3: Uygulamayı başlat ve kabul kriteri 3-4'ü doğrula**

- Pencere kapatılınca tepsiye küçülür; "Çık" ile kapanır.
- Tray "Hızlı Ekle" popup'ı açılır; kaydedilen etkinlik ana pencerede anında görünür.