# ReminderForAll

Renkli ve şık bir masaüstü ajanda/hatırlatıcı uygulaması. Tarih ve saat girdiğin etkinlikler için kaç gün/saat kaldığını gösterir, etkinliklere detaylı notlar ekleyebilir ve zamanı geldiğinde seçtiğin neşeli seslerle seni uyarır.

## Özellikler

- 🗓️ Etkinlik ekleme, düzenleme, silme ve tamamlama
- ⏳ Tarihe kalan gün/saat canlı geri sayım
- 📝 Etkinliklere detaylı renkli notlar
- 🎨 8 farklı canlı renk seçeneği
- 🔔 Zamanı gelen etkinlik için 6 gerçekçi enstrüman sesi (müzik kutusu, kilise çanı, ukulele, marimba, vibrafon, celesta)
- 🔍 Tümü / Yaklaşan / Tamamlanan filtreleri
- 💾 Otomatik veri kaydı (JSON)
- 🗂️ Sistem tepsisi: kapatınca tepsiye küçülür, menüden hızlı erişim
- ⚡ Hızlı etkinlik ekleme penceresi (tepsi menüsünden)
- 📦 Kurulabilir NSIS kurulumcu (`npm run dist`)
- 🔄 Otomatik güncelleme (GitHub Releases, `npm run publish`)

## Kurulum ve Çalıştırma

```bash
npm install
npm start
```

## Derleme ve Yayınlama

```bash
npm run dist     # NSIS kurulumcu üretir (dist/)
npm run publish  # GitHub Release'e yükler (GH_TOKEN gerekli)
```

## Teknolojiler

- Electron
- HTML / CSS / JavaScript
- Web Audio sentezi ile üretilen WAV sesler (`sounds/generate-sounds.js`)

## Sesleri Yeniden Üretmek

```bash
node sounds/generate-sounds.js
```

## Sürüm

v1.1.0