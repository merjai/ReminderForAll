const fs = require('fs')
const path = require('path')

const SAMPLE_RATE = 44100
const outDir = __dirname

function midi(n) { return 440 * Math.pow(2, (n - 69) / 12) }

function writeWav(filename, samples) {
  let peak = 0
  for (let i = 0; i < samples.length; i++) {
    const a = Math.abs(samples[i])
    if (a > peak) peak = a
  }
  const gain = peak > 0.9 ? 0.9 / peak : 1

  const buffer = Buffer.alloc(44 + samples.length * 2)
  buffer.write('RIFF', 0)
  buffer.writeUInt32LE(36 + samples.length * 2, 4)
  buffer.write('WAVE', 8)
  buffer.write('fmt ', 12)
  buffer.writeUInt32LE(16, 16)
  buffer.writeUInt16LE(1, 20)
  buffer.writeUInt16LE(1, 22)
  buffer.writeUInt32LE(SAMPLE_RATE, 24)
  buffer.writeUInt32LE(SAMPLE_RATE * 2, 28)
  buffer.writeUInt16LE(2, 32)
  buffer.writeUInt16LE(16, 34)
  buffer.write('data', 36)
  buffer.writeUInt32LE(samples.length * 2, 40)
  for (let i = 0; i < samples.length; i++) {
    buffer.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(samples[i] * gain * 32767))), 44 + i * 2)
  }
  fs.writeFileSync(filename, buffer)
}

function silence(duration) {
  return new Float32Array(Math.floor(SAMPLE_RATE * duration))
}

function concat(...parts) {
  let total = 0
  parts.forEach(p => { total += p.length })
  const out = new Float32Array(total)
  let off = 0
  parts.forEach(p => { out.set(p, off); off += p.length })
  return out
}

function mix(duration, parts) {
  const out = new Float32Array(Math.floor(SAMPLE_RATE * duration))
  parts.forEach(({ at, samples }) => {
    const start = Math.floor(SAMPLE_RATE * at)
    for (let i = 0; i < samples.length && start + i < out.length; i++) {
      out[start + i] += samples[i]
    }
  })
  return out
}

function addEcho(samples, delay = 0.18, decay = 0.35, taps = 3) {
  const delayN = Math.floor(SAMPLE_RATE * delay)
  const out = new Float32Array(samples.length + delayN * taps)
  out.set(samples)
  let amp = decay
  for (let r = 1; r <= taps; r++) {
    for (let i = 0; i < samples.length; i++) {
      out[i + delayN * r] += samples[i] * amp
    }
    amp *= decay
  }
  return out
}

// ---------- Instrument synthesizers ----------

function pluckString(freq, dur, vol = 0.5, damp = 0.996) {
  const n = Math.floor(SAMPLE_RATE * dur)
  const period = Math.max(2, Math.round(SAMPLE_RATE / freq))
  const buf = new Float32Array(period + 1)
  for (let i = 0; i < period; i++) buf[i] = (Math.random() * 2 - 1) * (1 - 0.4 * (i / period))
  const s = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const idx = i % period
    const nxt = (idx + 1) % (period + 1)
    const v = damp * 0.5 * (buf[idx] + buf[nxt])
    buf[idx] = v
    s[i] = v * vol * Math.pow(1 - i / n, 0.35)
  }
  return s
}

function piano(freq, dur, vol = 0.5) {
  const n = Math.floor(SAMPLE_RATE * dur)
  const s = new Float32Array(n)
  const partials = [1, 2, 3, 4, 5, 6]
  const amps = [1, 0.5, 0.26, 0.14, 0.08, 0.04]
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE
    const env = Math.min(1, t / 0.003) * Math.exp(-2.4 * t)
    let v = 0
    for (let p = 0; p < partials.length; p++) v += amps[p] * Math.sin(2 * Math.PI * freq * partials[p] * t)
    s[i] = v * env * vol
  }
  return s
}

function flute(freq, dur, vol = 0.4) {
  const n = Math.floor(SAMPLE_RATE * dur)
  const s = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE
    const vibrato = 1 + 0.008 * Math.sin(2 * Math.PI * 5 * t)
    const breath = (Math.random() * 2 - 1) * 0.06
    const env = Math.min(1, t / 0.06) * Math.min(1, (dur - t) / 0.08)
    s[i] = (Math.sin(2 * Math.PI * freq * vibrato * t) + 0.35 * Math.sin(4 * Math.PI * freq * vibrato * t) + breath) * env * vol
  }
  return s
}

function musicBox(freq, dur, vol = 0.35) {
  const n = Math.floor(SAMPLE_RATE * dur)
  const s = new Float32Array(n)
  const partials = [1, 2.76, 5.4, 8.9]
  const amps = [1, 0.6, 0.3, 0.12]
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE
    const env = Math.exp(-3.2 * t) * Math.min(1, t / 0.002)
    let v = 0
    for (let p = 0; p < partials.length; p++) v += amps[p] * Math.sin(2 * Math.PI * freq * partials[p] * t)
    s[i] = v * env * vol
  }
  return s
}

function marimba(freq, dur, vol = 0.45) {
  const n = Math.floor(SAMPLE_RATE * dur)
  const s = new Float32Array(n)
  const partials = [1, 3.93, 9.3]
  const amps = [1, 0.4, 0.12]
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE
    const env = Math.exp(-4.2 * t) * Math.min(1, t / 0.002)
    let v = 0
    for (let p = 0; p < partials.length; p++) v += amps[p] * Math.sin(2 * Math.PI * freq * partials[p] * t)
    s[i] = v * env * vol
  }
  return s
}

function churchBell(freq, dur, vol = 0.5) {
  const n = Math.floor(SAMPLE_RATE * dur)
  const s = new Float32Array(n)
  const partials = [1, 1.19, 1.49, 1.66, 2.41]
  const amps = [1, 0.7, 0.5, 0.3, 0.16]
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE
    const env = Math.exp(-1.4 * t) * Math.min(1, t / 0.004)
    let v = 0
    for (let p = 0; p < partials.length; p++) v += amps[p] * Math.sin(2 * Math.PI * freq * partials[p] * t)
    s[i] = v * env * vol
  }
  return s
}

function triangleHit(freq, dur, vol = 0.3) {
  const n = Math.floor(SAMPLE_RATE * dur)
  const s = new Float32Array(n)
  const partials = [1, 3, 5, 7, 9]
  const amps = [1, 0.4, 0.2, 0.1, 0.06]
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE
    const env = Math.exp(-3 * t) * Math.min(1, t / 0.001)
    let v = 0
    for (let p = 0; p < partials.length; p++) v += amps[p] * Math.sin(2 * Math.PI * freq * partials[p] * t)
    s[i] = v * env * vol
  }
  return s
}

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

function vibraphone(freq, dur, vol = 0.45) {
  const n = Math.floor(SAMPLE_RATE * dur)
  const s = new Float32Array(n)
  const partials = [1, 2.0, 3.01]
  const amps = [1, 0.55, 0.25]
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE
    const trem = 1 + 0.09 * Math.sin(2 * Math.PI * 5.5 * t)
    const env = Math.exp(-2.2 * t) * Math.min(1, t / 0.003)
    let v = 0
    for (let p = 0; p < partials.length; p++) v += amps[p] * Math.sin(2 * Math.PI * freq * partials[p] * trem * t)
    s[i] = v * env * vol
  }
  return s
}

function softPad(freq, dur, vol = 0.3) {
  const n = Math.floor(SAMPLE_RATE * dur)
  const s = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE
    const env = Math.min(1, t / 0.08) * Math.min(1, (dur - t) / 0.3)
    const v = Math.sin(2 * Math.PI * freq * t) + 0.5 * Math.sin(2 * Math.PI * freq * 2 * t) + 0.25 * Math.sin(2 * Math.PI * freq * 3.01 * t)
    s[i] = v * env * vol
  }
  return s
}

// ---------- Compositions (each uses 3+ instruments, each >= 1s) ----------

// MÜZİK KUTUSU: musicBox melody + harp plucks + deep bell bass
function composeChime() {
  const dur = 3.0
  const parts = []
  const melo = [76, 79, 83, 88]
  const harp = [72, 76, 79, 84]
  melo.forEach((n, i) => parts.push({ at: i * 0.3, samples: musicBox(midi(n), 1.1, 0.4) }))
  harp.forEach((n, i) => parts.push({ at: i * 0.3, samples: pluckString(midi(n), 0.8, 0.28, 0.994) }))
  parts.push({ at: 0, samples: churchBell(midi(48), 2.6, 0.2) })
  parts.push({ at: 1.2, samples: triangleHit(midi(88), 1.0, 0.16) })
  return addEcho(mix(dur, parts), 0.22, 0.3, 3)
}

// KİLİSE ÇANI: two deep bells + small bell echo + low bass
function composeDingDong() {
  const dur = 3.2
  const parts = []
  parts.push({ at: 0, samples: churchBell(midi(55), 2.8, 0.55) })
  parts.push({ at: 0.9, samples: churchBell(midi(52), 2.6, 0.45) })
  parts.push({ at: 0.9, samples: churchBell(midi(64), 2.0, 0.25) })
  parts.push({ at: 0, samples: softPad(midi(43), 3.0, 0.2) })
  parts.push({ at: 1.8, samples: triangleHit(midi(76), 1.0, 0.15) })
  return addEcho(mix(dur, parts), 0.28, 0.32, 3)
}

// NEŞELİ: ukulele strums + piano melody + flute harmony
function composeHappy() {
  const dur = 3.4
  const parts = []
  const chords = [[60, 64, 67], [67, 71, 74], [57, 60, 64], [53, 57, 60]]
  chords.forEach((ch, ci) => {
    ch.forEach(n => parts.push({ at: ci * 0.4, samples: pluckString(midi(n), 0.55, 0.3, 0.995) }))
    parts.push({ at: ci * 0.4, samples: pluckString(midi(ch[0] - 12), 0.55, 0.2, 0.995) })
  })
  const melody = [[76, 0], [79, 0.4], [81, 0.8], [79, 1.2], [76, 1.6], [74, 2.0], [71, 2.4], [72, 2.8]]
  melody.forEach(([n, at]) => parts.push({ at, samples: piano(midi(n), 0.9, 0.42) }))
  const fluteNotes = [[72, 0, 1.6], [69, 1.6, 1.7]]
  fluteNotes.forEach(([n, at, ln]) => parts.push({ at, samples: flute(midi(n), ln, 0.34) }))
  return addEcho(mix(dur, parts), 0.18, 0.3, 2)
}

// TROPİK: marimba melody + steel drum harmony + pluck bass
function composePop() {
  const dur = 2.2
  const parts = []
  const melo = [72, 74, 76, 79, 76, 74, 72, 76]
  melo.forEach((n, i) => parts.push({ at: i * 0.18, samples: marimba(midi(n), 0.45, 0.5) }))
  const harmony = [64, 67, 69, 71]
  harmony.forEach((n, i) => parts.push({ at: i * 0.18, samples: musicBox(midi(n + 12), 0.4, 0.2) }))
  parts.push({ at: 0, samples: pluckString(midi(48), 0.6, 0.28, 0.994) })
  parts.push({ at: 1.1, samples: pluckString(midi(43), 0.6, 0.28, 0.994) })
  return addEcho(mix(dur, parts), 0.15, 0.3, 2)
}

// VİBRAFON DİKKAT: vibraphone + triangle + soft pad
function composeAlarm() {
  const dur = 2.6
  const parts = []
  const notes = [81, 77, 81, 77, 81]
  notes.forEach((n, i) => parts.push({ at: i * 0.36, samples: vibraphone(midi(n), 0.9, 0.5) }))
  notes.forEach((n, i) => parts.push({ at: i * 0.36, samples: triangleHit(midi(n + 12), 0.6, 0.16) }))
  parts.push({ at: 0, samples: softPad(midi(65), 2.4, 0.2) })
  return addEcho(mix(dur, parts), 0.2, 0.3, 2)
}

// PIRILTI: celesta glissando + harp glissando + shimmer bell
function composeSparkle() {
  const dur = 2.0
  const parts = []
  const gliss = [84, 88, 91, 96, 100, 103]
  gliss.forEach((n, i) => parts.push({ at: i * 0.14, samples: musicBox(midi(n), 0.8, 0.38) }))
  gliss.forEach((n, i) => parts.push({ at: i * 0.14, samples: pluckString(midi(n - 12), 0.7, 0.24, 0.995) }))
  parts.push({ at: 0.98, samples: churchBell(midi(91), 1.4, 0.22) })
  parts.push({ at: 0.98, samples: triangleHit(midi(103), 1.0, 0.2) })
  return addEcho(mix(dur, parts), 0.16, 0.3, 2)
}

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

if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true })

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

for (const [file, fn] of Object.entries(compositions)) {
  writeWav(path.join(outDir, file), fn())
  const st = fs.statSync(path.join(outDir, file))
  console.log('Üretildi:', file, '(' + (st.size / 1024).toFixed(0) + ' KB)')
}