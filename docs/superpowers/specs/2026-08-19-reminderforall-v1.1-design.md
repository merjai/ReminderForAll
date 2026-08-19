# ReminderForAll v1.1 — Tasarım Dokümanı

Tarih: 2026-08-19
Hedef sürüm: v1.1.0

## Amaç

ReminderForAll'u "bitmiş bir masaüstü ürünü" haline getirmek. Üç bağımsız alt-proje tek
sürümde toplanır: (1) test edilebilir modüler temel, (2) sistem tepsisi + hızlı etkinlik
ekleme, (3) kurulabilir paket + otomatik güncelleme. Kod kalitesi her üçünü de destekler.

## Bağlam

Mevcut uygulama Electron üzerinde çalışır:
- `main.js` — pencere oluşturma, IPC (`load-data`, `save-data`), JSON okuma/yazma, tek örnek kilidi
- `preload.js` — `contextBridge` ile `ajandaAPI` (loadData, saveData)
- `renderer.js` — tüm UI mantığı (geri sayım, filtreler, renkler, sesler, modal)
- Veri: `agenda-data.json`, `app.getPath('userData')` altında

Sorunlar:
- Saf mantık (`getTimeLeft`, `formatDate`, `getStatus`) `renderer.js` içine gömülü — test edilemez.
- Veri okuma/yazma `main.js` içinde, Electron API'lerine bağımlı — test edilemez.
- Uygulama paketlenmemiş (`npm start` ile çalışıyor), kurulumcu ve güncelleme yok.

## Yaklaşım

Modüler temel + entegrasyon + dağıtım (A). Sıra önemli: önce mantık modüllere ayrılır ve
test edilir, sonra bu modüller üzerine tray/popup kurulur, en son paketleme yapılır.

## Bölüm 1 — Modüler Temel + Testler

### Yapı

```
src/
  countdown.js   # getTimeLeft, formatDate, getStatus — çift ortam deseni
  storage.js     # readData, writeData, validateData, migrate — Electron bağımsız
scripts/
  generate-icon.js  # takvim ikonu üreten PNG (tray + kurulum ikonu)
test/
  countdown.test.js
  storage.test.js
```

### src/countdown.js

- İçerik: `getTimeLeft(dateStr)`, `formatDate(iso)`, `getStatus(e)`.
- Mevcut `renderer.js` içindeki implementasyonlar birebir taşınır (davranış değişmez).
- Çift ortam deseni: hem tarayıcıda `<script>` ile (global olarak `window.Countdown`),
  hem Node'da `require` ile çalışır. Çünkü renderer'da `nodeIntegration` kapalı.

### src/storage.js

- İçerik: `readData(filePath)`, `writeData(filePath, data)`, `validateData(data)`, `migrate(oldPath, newPath)`.
- Tüm fonksiyonlar dosya yolunu parametre alır; `electron.app`'e bağımlılık yok.
- `readData`: dosya yoksa/bozuksa `{ events: [], settings: { sound: 'chime' } }` döner;
  eski dizi formatını `{ events }` nesnesine çevirir; settings birleştirir.
- `validateData`: her etkinliğin `title`, `date`, `color` alanlarını zorunlu kılar,
  bozuk kayıtları ayıklar; dönüş her zaman geçerli bir veri nesnesidir.
- `migrate`: hedef dosya yoksa kaynak dosyayı kopyalar (mevcut `migrateOldData` davranışı).

### Refactor

- `main.js`: `migrateOldData`, `readData`, `writeData` fonksiyonları `src/storage.js`
  kullanacak şekilde sadeleştirilir. `getDataFile()` main'de kalır (Electron'a bağımlı).
- `renderer.js`: `getTimeLeft`, `formatDate`, `getStatus` silinir; `index.html`'e
  `src/countdown.js` script etiketi eklenir.

### Testler

- Araç: Node'un yerleşik `node:test` + `node --test` (sıfır bağımlılık).
- `package.json`'a script: `"test": "node --test test/"`.
- `countdown.test.js`: past/saat/dakika durumları, 3 gün eşiği ("soon"), tamamlanma durumu.
- `storage.test.js`: geçerli okuma, bozuk JSON → varsayılanlar, eski dizi formatı dönüşümü,
  yazma turu, migrate kopyalama, validateData ayıklama. Testler geçici dizin kullanır.

### scripts/generate-icon.js

- Mevcut `sounds/generate-sounds.js` desenini izler (Node script, dosya üretir).
- Basit, stilize takvim ikonu üretir (renkli kare + tarih kancaları).
- Çıktılar: `build/icon.png` (512x512, kurulum ikonu) ve `build/tray-icon.png` (32x32, tray).
- PNG üretimi için yerleşik `zlib` ile minimal PNG yazıcı (harici bağımlılık yok).

## Bölüm 2 — Tray + Hızlı Ekleme

### Tray

- `main.js`'te `Tray` oluşturulur; `build/tray-icon.png` kullanılır.
- Menü: **Aç** (pencereyi göster/odakla), **Hızlı Ekle** (popup'ı aç), **Sesi Değiştir**
  (ana pencereyi aç + ses ayarlarını göster), **Çık** (gerçek çıkış).
- "Sesi Değiştir" mekanizması: main, `mainWindow.webContents.send('open-settings')`
  gönderir; renderer bu sinyali dinleyip ses ayarları modalını açar (preload'a
  `onOpenSettings` aboneliği eklenir).
- Davranış değişikliği: pencere kapatılınca uygulama kapanmaz, tepsiye küçülür.
  Gerçek çıkış yalnızca tray menüsündeki "Çık" ile olur.
- Tek örnek kilidi korunur; `second-instance` olayı pencereyi gösterir.

### Hızlı Ekleme Popup'ı

- Çerçevesiz, en üstte duran (always-on-top), küçük pencere (~400x520).
- Alanlar: başlık, tarih/saat (`datetime-local`), renk seçimi (8 swatch), isteğe bağlı not.
- Tray menüsünden açılır; ESC/kapatma ile kapanır.
- Mevcut renk listesi ve stille bütünleşir (`styles.css`).

### Veri Akışı (Hızlı Ekleme)

1. Popup'ta "Kaydet" → `preload` üzerinden IPC `quick-add` çağrısı.
2. `main.js` handler'ı: mevcut veriyi okur → yeni etkinliği ekler (aynı `saveEvent` alan
   şemasıyla: `id`, `title`, `date`, `note`, `color`, `completed: false`, `notified: false`,
   `createdAt`) → yazar.
3. `mainWindow.webContents.send('data-changed')` ile ana pencereye sinyal.
4. Ana pencere veriyi yeniden yükler ve yeniden çizer.
5. Tüm yazmalar tek noktadan (main process) geçer; renderer asla doğrudan dosya yazmaz.

### preload.js

- `ajandaAPI`'ye `quickAdd(event)` eklenir.
- `onDataChanged(callback)` ile `data-changed` olayına abone olunur (renderer'da yeniden yükleme).
- `onOpenSettings(callback)` ile `open-settings` olayına abone olunur (ses modalını açar).

## Bölüm 3 — Paketleme + Otomatik Güncelleme

### electron-builder

- `devDependencies`'e eklenir.
- Yapılandırma (package.json `build` alanı):
  - `appId: com.reminderforall.app`
  - `productName: ReminderForAll`
  - `win` → hedef `nsis` (kurulumcu), ikon `build/icon.png`
  - `files`: main.js, preload.js, renderer.js, index.html, styles.css, src/, sounds/, package.json
  - `publish: github`
- Scripts:
  - `"dist": "electron-builder"` — kurulumcu üretir
  - `"publish": "electron-builder --publish always"` — GitHub Release'e yükler (`GH_TOKEN` gerekli)

### electron-updater

- `dependencies`'e eklenir.
- `main.js`'te: `autoUpdater` başlangıçta güncelleme kontrol eder; güncelleme varsa
  indirir, indirme tamamlanınca kullanıcıya bildirir; çıkışta kurar.
- Güncelleme akışı hatalara karşı sessizce başarısız olur (kullanıcı deneyimini bozmaz).

### İmzalama

- Şimdilik kod imzası yok. Windows SmartScreen "Bilinmeyen yayıncı" uyarısı gösterir;
  kullanıcı "Yine de çalıştır" ile kurabilir. Sonraki sürümde sertifika eklenebilir.

### Versiyon

- `package.json` `version` → `1.1.0`.
- README güncellenir (yeni özellikler, build/publish komutları, gereksinimler: GH_TOKEN).

## Kabul Kriterleri

1. `npm test` çalışır ve tüm testler geçer.
2. `npm start` ile uygulama açılır; etkinlik ekle/düzenle/sil/tamamla çalışır (davranış korunur).
3. Pencere kapatılınca uygulama tepsiye küçülür; "Çık" ile kapanır.
4. Tray menüsünden "Hızlı Ekle" popup'ı açılır, kaydedilen etkinlik ana pencerede anında görünür.
5. `npm run dist` NSIS kurulumcu üretir.
6. GitHub'a release yayınlanınca `electron-updater` güncellemeyi indirip kurar.
7. Veri dosyası uyumsuzluğu (bozuk JSON, eski format) kullanıcı deneyimini bozmaz.