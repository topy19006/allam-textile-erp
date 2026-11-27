import { mkdirSync, writeFileSync } from 'fs'
import { resolve } from 'path'
import { deflateSync } from 'zlib'

function crc32(buf: Buffer): number {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i]!
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1))
    }
  }
  return (c ^ 0xffffffff) >>> 0
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length, 0)
  const t = Buffer.from(type, 'ascii')
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0)
  return Buffer.concat([len, t, data, crc])
}

function createBrandPng(size: number): Buffer {
  const rows: Buffer[] = []
  for (let y = 0; y < size; y++) {
    const row = Buffer.alloc(1 + size * 4)
    row[0] = 0 // filter none
    for (let x = 0; x < size; x++) {
      const idx = 1 + x * 4
      const border = x < 16 || y < 16 || x >= size - 16 || y >= size - 16
      const stripe = Math.abs(x - y) < 18 || Math.abs(x + y - size) < 18
      if (border) {
        row[idx] = 0x00; row[idx + 1] = 0x28; row[idx + 2] = 0x8e; row[idx + 3] = 0xff
      } else if (stripe) {
        row[idx] = 0xf9; row[idx + 1] = 0x73; row[idx + 2] = 0x16; row[idx + 3] = 0xff
      } else {
        row[idx] = 0x1e; row[idx + 1] = 0x40; row[idx + 2] = 0xaf; row[idx + 3] = 0xff
      }
    }
    rows.push(row)
  }

  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // RGBA
  ihdr[10] = 0
  ihdr[11] = 0
  ihdr[12] = 0

  const idat = deflateSync(Buffer.concat(rows))
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0))
  ])
}

function wrapPngInIco(png: Buffer, size: number): Buffer {
  const header = Buffer.alloc(6)
  header.writeUInt16LE(0, 0) // reserved
  header.writeUInt16LE(1, 2) // ICO type
  header.writeUInt16LE(1, 4) // 1 image

  const entry = Buffer.alloc(16)
  entry[0] = size === 256 ? 0 : size
  entry[1] = size === 256 ? 0 : size
  entry[2] = 0
  entry[3] = 0
  entry.writeUInt16LE(1, 4)
  entry.writeUInt16LE(32, 6)
  entry.writeUInt32LE(png.length, 8)
  entry.writeUInt32LE(22, 12) // offset after header+entry

  return Buffer.concat([header, entry, png])
}

const buildDir = resolve('build')
mkdirSync(buildDir, { recursive: true })
const png = createBrandPng(256)
writeFileSync(resolve(buildDir, 'icon.png'), png)
writeFileSync(resolve(buildDir, 'icon.ico'), wrapPngInIco(png, 256))
console.log('Generated build/icon.png and build/icon.ico')
