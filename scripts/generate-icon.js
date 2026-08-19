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
