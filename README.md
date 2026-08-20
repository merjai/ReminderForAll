# ReminderForAll

## 📥 İndir ve Kur

**Windows için kurulum dosyasını buradan indir:**

[⬇️ ReminderForAll Setup 1.2.0.exe](https://github.com/merjai/ReminderForAll/releases/download/v1.0.1/ReminderForAll.Setup.1.2.0.exe)

> İndirirken "güvenilmeyen dosya" uyarısı çıkarsa: **Daha fazla bilgi → Yine de çalıştır** de, kurulum başlasın.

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
- ⏱️ Canlı geri sayımda saniye göstergesi
- 🔔 Etkinlik başına birden fazla hatırlatıcı (native bildirim + uygulama içi pencere + ses)
- 🔊 3 hatırlatıcı sesi (klasik tik, dijital bip, zil) — ayarlardan seçilir
- ⏳ Hatırlatıcı penceresi 15 sn sonra otomatik kapanır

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

v1.2.0