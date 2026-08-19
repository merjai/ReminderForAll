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

## Kurulum ve Çalıştırma

```bash
npm install
npm start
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

v1.0.0