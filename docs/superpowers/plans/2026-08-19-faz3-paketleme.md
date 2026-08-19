# Faz 3: Paketleme + Otomatik Güncelleme Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Uygulamayı NSIS kurulumcu ile paketlemek, GitHub Releases üzerinden otomatik güncelleme sağlamak ve sürümü 1.1.0'a çekmek.

**Architecture:** electron-builder NSIS hedefiyle kurulabilir .exe üretir ve GitHub'a yayınlar. electron-updater, main process'te başlangıçta güncelleme kontrol eder, indirir ve çıkışta kurar. Kod imzası yoktur (SmartScreen uyarısı tolere edilir).

**Tech Stack:** electron-builder (devDep), electron-updater (dep), GitHub Releases.

**Spec:** `docs/superpowers/specs/2026-08-19-reminderforall-v1.1-design.md` (Bölüm 3)

## Global Constraints

- `appId: com.reminderforall.app`, `productName: ReminderForAll`
- `win.target: ["nsis"]`, ikon `build/icon.png`
- `publish: github`, repo `merjai/ReminderForAll`
- electron-updater `dependencies`'te, electron-builder `devDependencies`'te.
- `files` listesi: main.js, preload.js, renderer.js, quick-add.html, quick-add-renderer.js, index.html, styles.css, src/, sounds/, build/, package.json
- Sürüm `1.1.0`; README güncellenir.
- Güncelleme hataları sessizce başarısız olur (kullanıcı deneyimi bozulmaz).

---

### Task 1: Bağımlılıklar + electron-builder yapılandırması

**Files:**
- Modify: `package.json`
- Modify: `.gitignore` (dist çıktılarını yok say)

**Interfaces:**
- Consumes: yok
- Produces: `npm run dist` ve `npm run publish` script'leri, `build` yapılandırması

- [ ] **Step 1: Bağımlılıkları ekle**

Run: `npm install --save-dev electron-builder`
Run: `npm install --save electron-updater`

- [ ] **Step 2: `package.json`'ı güncelle**

```json
{
  "name": "reminderforall",
  "version": "1.1.0",
  "description": "ReminderForAll - Renkli ve şık bir masaüstü ajanda uygulaması",
  "main": "main.js",
  "scripts": {
    "start": "node start.js",
    "test": "node --test test/",
    "dist": "electron-builder",
    "publish": "electron-builder --publish always"
  },
  "build": {
    "appId": "com.reminderforall.app",
    "productName": "ReminderForAll",
    "files": [
      "main.js",
      "preload.js",
      "renderer.js",
      "quick-add.html",
      "quick-add-renderer.js",
      "index.html",
      "styles.css",
      "src/",
      "sounds/",
      "build/",
      "package.json"
    ],
    "win": {
      "target": ["nsis"],
      "icon": "build/icon.png"
    },
    "nsis": {
      "oneClick": false,
      "allowToChangeInstallationDirectory": true,
      "createDesktopShortcut": true,
      "createStartMenuShortcut": true
    },
    "publish": [
      {
        "provider": "github",
        "owner": "merjai",
        "repo": "ReminderForAll"
      }
    ]
  },
  "dependencies": {
    "electron-updater": "^6.3.9"
  },
  "devDependencies": {
    "electron": "^33.0.0",
    "electron-builder": "^25.1.8"
  }
}
```

Not: Bağımlılık sürümleri `npm install`'ın kurduğu gerçek sürümlerle tutarlı olmalı; package.json otomatik yazılır.

- [ ] **Step 3: `.gitignore`'a dist ekle**

`.gitignore`'ın sonuna ekle:

```
dist/
```

- [ ] **Step 4: Doğrula** — `node -e "const p=require('./package.json'); console.log(p.version, p.scripts.dist)"` çıktısı `1.1.0` ve `electron-builder` olmalı

Run: `node -e "const p=require('./package.json'); console.log(p.version, p.scripts.dist)"`

- [ ] **Step 5: Commit**

```bash
git add package.json package-lock.json .gitignore
git commit -m "feat: electron-builder yapılandırması + electron-updater bağımlılığı"
```

---

### Task 2: `main.js` — autoUpdater entegrasyonu

**Files:**
- Modify: `main.js`

**Interfaces:**
- Consumes: `electron-updater`'ın `autoUpdater`'ı
- Produces: güncelleme kontrolü + indirme + kurma akışı

- [ ] **Step 1: import + değişken ekle**

```js
const { dialog } = require('electron')
const { autoUpdater } = require('electron-updater')
```

- [ ] **Step 2: autoUpdater olay dinleyicilerini ekle** (dosya sonuna, `createWindow`'dan sonra)

```js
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
```

- [ ] **Step 3: `app.whenReady` içinde çağır**

`createTray()` çağrısından sonra:

```js
    setupAutoUpdater()
    if (app.isPackaged) {
      autoUpdater.checkForUpdatesAndNotify().catch(() => {})
    }
```

- [ ] **Step 4: Doğrula** — `node --check main.js` çıktısı boş olmalı

Run: `node --check main.js`

- [ ] **Step 5: Commit**

```bash
git add main.js
git commit -m "feat: otomatik güncelleme entegrasyonu"
```

---

### Task 3: README güncelleme + sürüm doğrulama

**Files:**
- Modify: `README.md`

**Interfaces:**
- Consumes: yok
- Produces: güncel belgeler

- [ ] **Step 1: README'yi güncelle**

Sürüm satırını `v1.0.0` → `v1.1.0` yap ve özellik listesine şunları ekle:

```markdown
- 🗂️ Sistem tepsisi: kapatınca tepsiye küçülür, menüden hızlı erişim
- ⚡ Hızlı etkinlik ekleme penceresi (tepsi menüsünden)
- 📦 Kurulabilir NSIS kurulumcu (`npm run dist`)
- 🔄 Otomatik güncelleme (GitHub Releases, `npm run publish`)
```

Kurulum ve Çalıştırma bölümüne build/publish komutlarını ekle:

```markdown
## Derleme ve Yayınlama

```bash
npm run dist     # NSIS kurulumcu üretir (dist/)
npm run publish  # GitHub Release'e yükler (GH_TOKEN gerekli)
```
```

- [ ] **Step 2: Sürüm tutarlılığını doğrula**

Run: `node -e "const p=require('./package.json'); console.log('version:', p.version)"`
Expected: `version: 1.1.0`

- [ ] **Step 3: Commit**

```bash
git add README.md
git commit -m "docs: v1.1 özellikleri ve build/publish komutları"
```

---

### Task 4: Paketleme doğrulaması

**Files:**
- Test: `dist/` çıktısı

- [ ] **Step 1: Kurulumcu üret**

Run: `npm run dist`
Expected: `dist/ReminderForAll Setup 1.1.0.exe` üretilir (başarılı bitiş)

- [ ] **Step 2: Çıktıyı doğrula**

Run: `Get-ChildItem dist | Select-Object Name, Length`
Expected: `.exe` kurulumcu + `latest.yml` mevcut (electron-updater için gerekli)

- [ ] **Step 3: Tüm testleri koş**

Run: `npm test`
Expected: 12 test PASS

- [ ] **Step 4: Kabul kriteri 5-6'yı not et**

- `npm run dist` NSIS kurulumcu üretir. ✔ (Task 4 Step 1)
- GitHub'a release yayınlanınca electron-updater güncellemeyi indirir/kurar — yayınlama, `GH_TOKEN` ile `npm run publish` kullanılarak yapılır; bu adım ayrı bir operasyonel eylemdir (kullanıcı tarafında).

- [ ] **Step 5: Commit (varsa dağıtım değişiklikleri için)**

dist/ ve node_modules gitignore'landığı için commit gerekmez.