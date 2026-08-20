# ReminderForAll v1.2 — Tasarım Dokümanı

Tarih: 2026-08-20
Hedef sürüm: v1.2.0

## Amaç

v1.1'in "bitmiş ürün" temeli üzerine yeni özellikler eklemek: canlı geri sayımda saniye
göstergesi, etkinlik başına birden fazla hatırlatıcı (bildirim + uygulama içi pencere),
3 çeşit tik sesi ve genel ses ayarı. Hatırlatıcılar main process'te çalışır — uygulama
tepsideyken de zamanı gelince bildirir.

## Bağlam

Mevcut uygulama Electron üzerinde çalışır (v1.1):
- `src/storage.js` — `readData`, `writeData`, `validateData`, `migrate` (Electron bağımsız, test edilebilir)
- `src/countdown.js` — `getTimeLeft`, `formatDate`, `getStatus` (çift ortam deseni)
- `main.js` — pencere + tray + quick-add IPC + autoUpdater
- `renderer.js` — UI mantığı; "zamanı geldi" kontrolü (`checkDueEvents`) renderer'da çalışır ve ses çalar
- Veri: `agenda-data.json`, `app.getPath('userData')` altında

v1.2 ihtiyaçları:
- Geri sayımda saniyenin canlı görünmesi.
- Etkinlik zamanından önce hatırlatma (native bildirim + uygulama içi pencere + ses).
- Uygulama tepside kapalıyken de hatırlatıcıların çalışması.
- Genel "hatırlatıcı sesi" ayarı (mevcut `sound` ayrı kalır).

## Kapsam Kararları (onaylanan)

1. **Saniye göstergesi** — canlı geri sayımda. Metin kuralları: gün varsa "5 gün 3 saat
   kaldı" (saniye yok), saat varsa "3 saat 24 dakika kaldı", dakika varsa "4 dakika 30
   saniye kaldı", altında "45 saniye kaldı". 1 sn'lik **hafif güncelleyici** (tam render
   değil, sadece rozet + ticker metni güncellenir).
2. **Hatırlatıcılar** — ana formda (hızlı ekleme değişmez): "hatırlatıcı ister misin?"
   sorusu → **hazır seçenekler + özel süre** (sayı + birim), etkinlik başına **birden
   fazla**, chip listesi + × ile çıkarma, düzenlemede önceden işaretli.
3. **Veri modeli** — etkinliğe `reminders: []`; her biri `{ id, minutesBefore, fired: false }`
   (dakika cinsinden, tarihe göre yeniden hesaplanır). `validateData` korur (geçersiz
   `minutesBefore` düşer, eksikse `[]`). Eski veri geriye uyumlu.
4. **Tetikleme** — main process'te **5 sn'lik tarayıcı** (`readData` → tetiklenmemiş
   hatırlatıcı tara → `fired: true` + `writeData`). Renderer'a bağımlı değil, tepsideyken
   de çalışır.
5. **Bildirim** — native Windows bildirimi + **uygulama içi küçük pencere** (çerçevesiz,
   her zaman üstte, ~360×200) + tik sesi. Pencere `reminder.html` + `reminder-renderer.js`,
   `reminder-notify`/`reminder-dismiss` IPC.
6. **Tamam butonu / 15 sn** — Tamam'a basılınca pencere kapanır; basılmazsa 15 sn sonra
   otomatik kapanır; native bildirim Windows zaman aşımıyla kaybolur.
7. **Tik sesleri** — 3 çeşit: **klasik tik** (tik-tak), **dijital bip**, **zil/çıngırak**;
   ≥0.5 sn; `sounds/generate-sounds.js`'e eklenir (`tik.wav`, `bip.wav`, `zil.wav`).
8. **Ses seçimi** — **genel ayar**: `settings.reminderSound` (`tik`/`bip`/`zil`, varsayılan
   `tik`). Ayarlar bölümüne ikinci ses listesi ("Hatırlatıcı Sesi") + önizleme. Mevcut
   `sound` (etkinlik uyarısı) ayrı kalır.
9. **Düzenleme** — süre cinsinden saklandığı için tarih değişince tetiklenmemiş
   hatırlatıcılar yeni tarihe göre otomatik kayar.
10. **Geç hatırlatıcılar** — uygulama açıldığında zamanı geçmiş tetiklenmemiş olanlar
    **atlanır**.
11. Mevcut `checkDueEvents` (etkinlik zamanı geldi uyarısı) renderer'da aynen kalır.

## Bölüm 1 — Veri Modeli ve Countdown (`src/storage.js`, `src/countdown.js`)

### Etkinlik şeması

- Etkinliğe `reminders: []` eklenir. Her hatırlatıcı: `{ id, minutesBefore (süre), fired: false }`
  — süre dakika cinsinden saklanır (tarihe göre yeniden hesaplama kolaylığı).
  Örn. 1 hafta = 10080, 1 gün = 1440, 5 saat = 300, 10 dakika = 10.

### src/storage.js

- `getDefaultSettings` → `{ sound: 'chime', reminderSound: 'tik' }`.
- `validateData` reminders alanını koruyacak şekilde genişler:
  - `reminders` yoksa → `[]` (geriye uyumlu).
  - Her hatırlatıcıda `minutesBefore` pozitif sayı değilse hatırlatıcı düşer.
  - `fired` eksikse `false` varsayılır.
  - `settings.reminderSound` geçerli değerlerden (`tik`/`bip`/`zil`) değilse `tik` varsayılır.

### src/countdown.js

- `getTimeLeft` saniye de döndürür: `{ status, text, days, hours, minutes, seconds }`.
- Yeni metin kuralları:
  - gün varsa → "5 gün 3 saat kaldı" (saniye gösterme)
  - saat varsa → "3 saat 24 dakika kaldı"
  - dakika varsa → "4 dakika 30 saniye kaldı"
  - dakika altında → "45 saniye kaldı"

### Birim testler

- `test/countdown.test.js`: saniye alanı, yeni metin kuralları (gün/saat/dakika/saniye).
- `test/storage.test.js`: reminders validation (geçersiz `minutesBefore` düşer, eksik alan
  varsayılan), `reminderSound` varsayılanı. Mevcut testler korunur.

## Bölüm 2 — Tik Sesleri ve Genel Ses Ayarı

### sounds/generate-sounds.js

- 3 yeni sentez eklenir: `tik.wav` (klasik tik-tak), `bip.wav` (dijital bip),
  `zil.wav` (zil/çıngırak). Her biri ≥0.5 sn. Mevcut üretim deseni korunur.

### Genel ayar

- `settings.reminderSound` (`tik`/`bip`/`zil`, varsayılan `tik`).
- Ayarlar bölümüne ikinci ses listesi ("Hatırlatıcı Sesi") + önizleme (çal butonu).
- Mevcut `sound` (etkinlik uyarısı) ayrı kalır, davranışı değişmez.

## Bölüm 3 — Hatırlatıcı Tarayıcı + Bildirim (main process)

### 5 sn'lik tarayıcı

- `main.js`'te `setInterval` ile 5 sn'de bir `readData` → tetiklenmemiş hatırlatıcı tara.
- Koşul: `reminder.minutesBefore` süresi dolmuşsa (etkinlik tarihi − minutesBefore ≤ şimdi)
  → `fired: true` + `writeData` + bildirim tetikle.
- Renderer'a bağımlı değil; tepsideyken de çalışır.
- Uygulama açılışında: zamanı geçmiş tetiklenmemiş hatırlatıcılar **atlanır** (fired işaretlenir,
  bildirim verilmez).

### Bildirim

- Native Windows bildirimi (`new Notification`) + uygulama içi küçük pencere + tik sesi.
- Pencere: çerçevesiz, her zaman üstte, ~360×200, `reminder.html` + `reminder-renderer.js`.
- İçerik: etkinlik adı, "X kaldı" (örn. "10 dakika kaldı"), **Tamam** butonu, ses çalar.
- 15 sn sonra otomatik kapanır (Tamam'a basılmazsa).
- IPC: `reminder-notify` (main → pencere verisi), `reminder-dismiss` (pencere → main, kapat).
- `preload.js`: reminder kanalları için köprü (pencere kendi renderer'ı olduğundan gerekebilir).

### Düzenleme kayması

- Süre cinsinden saklandığı için tarih değişince tetiklenmemiş hatırlatıcılar yeni tarihe
  göre otomatik kayar (ekstra mantık gerekmez — hesaplama anında yapılır).

## Bölüm 4 — UI (renderer)

### Ana form

- "Yeni Etkinlik" / "Düzenle" formuna "🔔 Hatırlatıcı eklemek ister misin?" bölümü
  (başlangıçta kapalı, geçiş ile açılır).
- Hazır seçenekler (örn. 10 dakika, 1 saat, 3 saat, 1 gün, 1 hafta) + özel süre (sayı + birim).
- Chip listesi + × ile çıkarma. Düzenlemede önceden işaretli (mevcut `reminders` gösterilir).

### Ayarlar

- İkinci ses listesi: "Hatırlatıcı Sesi" (`tik`/`bip`/`zil`) + önizleme.

### Saniye göstergesi

- 1 sn'lik hafif güncelleyici: tam render değil, sadece geri sayım rozeti + ticker metni
  güncellenir. Yeni `getTimeLeft` çıktısı (saniye dahil) kullanılır.

## Dosya Değişiklik Listesi

| Dosya | Değişiklik |
|---|---|
| `src/storage.js` | `validateData` reminders alanını korur (geçersiz `minutesBefore` düşer, eksikse `[]`); `reminderSound` varsayılanı |
| `src/countdown.js` | `getTimeLeft` saniye döndürür + yeni metin kuralları |
| `test/storage.test.js` | reminders validation testleri |
| `test/countdown.test.js` | saniye + yeni metin kuralları testleri |
| `sounds/generate-sounds.js` | 3 yeni sentez: `tik.wav`, `bip.wav`, `zil.wav` (≥0.5 sn) |
| `main.js` | 5 sn'lik hatırlatıcı tarayıcı (setInterval), native bildirim, reminder penceresi yönetimi (`reminder-notify`/`reminder-dismiss` IPC), "geç hatırlatıcı atla" |
| `reminder.html` + `reminder-renderer.js` (yeni) | uygulama içi bildirim penceresi: etkinlik adı, "X kaldı", Tamam butonu, ses çalar, 15 sn otomatik kapanma |
| `preload.js` | reminder kanalları için köprü |
| `renderer.js` | form: hatırlatıcı bölümü + chip listesi; ayarlar: 2. ses listesi; 1 sn'lik hafif güncelleyici |
| `index.html` | form + ayarlar HTML'i |
| `styles.css` | yeni bileşen stilleri (hatırlatıcı chip'leri, bildirim penceresi) |
| `package.json` | version → 1.2.0 |
| `README.md` | yeni özellikler |

## Test Stratejisi

- **Birim (node:test):** storage reminders validation; countdown saniye + metin kuralları.
  Mevcut 12 test korunur, yeni testler eklenir.
- **Kod yolu (review):** hatırlatıcı tarayıcı → fired işaretleme → native bildirim → pencere
  aç → 15 sn kapanma; geç hatırlatıcı atlama; düzenlemede süre bazlı kayma.
- **Doğrulama:** `npm test` + `node --check` + `npm start` (manuel: etkinlik gir, 10 sn önce
  hatırlatıcı kur, tetiklenmeyi gör).

## Uygulama Sırası (sırayla, her biri test edilip onaylanır)

1. **Faz A — Veri + countdown:** storage.js reminders, countdown saniye + testler
2. **Faz B — Sesler:** 3 tik sesi üretimi (`generate-sounds.js`) + ayarlar alanı (`reminderSound`)
3. **Faz C — Hatırlatıcı tarayıcı + bildirim:** main.js tarayıcı, native bildirim, reminder
   penceresi, 15 sn kapanma, geç atlama
4. **Faz D — UI:** form hatırlatıcı bölümü, chip listesi, ayarlar 2. ses listesi, saniye
   göstergesi + 1 sn güncelleyici
5. **Faz E — Paketleme:** sürüm 1.2.0, `npm run dist`, README

## Kabul Kriterleri

1. `npm test` çalışır ve tüm testler geçer (mevcut + yeni).
2. `npm start` ile uygulama açılır; geri sayımda saniye canlı görünür.
3. Etkinliğe birden fazla hatırlatıcı eklenebilir; düzenlemede önceden işaretli gelir.
4. Süre dolunca native bildirim + uygulama içi pencere + seçilen tik sesi tetiklenir.
5. Pencere 15 sn sonra kendiliğinden kapanır (Tamam'a basılmazsa).
6. Uygulama tepsideyken de hatırlatıcı çalışır.
7. Tarih değiştirilince tetiklenmemiş hatırlatıcılar yeni tarihe göre kayar.
8. Uygulama açılışında geçmiş tetiklenmemiş hatırlatıcılar atlanır, bildirim verilmez.
9. `npm run dist` NSIS kurulumcu üretir (1.2.0).