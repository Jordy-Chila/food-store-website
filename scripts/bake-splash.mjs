// Genera src/assets/salpicadura.png: una única textura en grises + alfa.
// Son metabolas trazadas por rayos; el color lo pone después el shader según el sabor.
import { writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { fileURLToPath } from 'node:url'
import { deflateSync } from 'node:zlib'

const SIZE = 1024
const SS = 2
const BLEND = 62

function mulberry(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function buildBalls() {
  const rnd = mulberry(20)
  const balls = []
  const add = (x, y, z, r) => balls.push([x, y, z, r])

  // Cuerpo: un anillo grueso e irregular que queda detrás del vaso.
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * Math.PI * 2
    const r = 0.3 + 0.045 * Math.sin(a * 3 + 1) + 0.03 * Math.sin(a * 7)
    add(Math.cos(a) * r, Math.sin(a) * r * 0.92, 0.1 * Math.sin(a * 2), 0.05 + 0.022 * Math.sin(a * 5))
  }

  // Brazos: salen del anillo, se afinan, se curvan y acaban en gota.
  const arms = 27
  for (let i = 0; i < arms; i++) {
    const a = (i / arms) * Math.PI * 2 + (rnd() - 0.5) * 0.24
    const side = Math.abs(Math.cos(a))
    const length = (0.26 + rnd() * 0.36) * (0.72 + 0.42 * side) * (Math.sin(a) < -0.5 ? 0.62 : 1)
    const bend = (rnd() - 0.5) * 0.7
    const thick = 0.02 + rnd() * 0.026
    const steps = 30
    let end
    for (let n = 0; n <= steps; n++) {
      const t = n / steps
      const d = 0.3 + length * t
      const turn = a + bend * t * t
      const neck = 1 - 0.38 * Math.exp(-(((t - 0.8) / 0.09) ** 2))
      const r = (thick * (1 - t) ** 1.3 + 0.0045) * neck - 0.006 * Math.sin(t * 17 + i) * t * (1 - t)
      end = [Math.cos(turn) * d, Math.sin(turn) * d * 0.96 - 0.09 * t * t, 0.2 * Math.sin(i * 2.1) * t]
      add(...end, r)
    }
    add(...end, 0.014 + rnd() * 0.022)
    // Gotas sueltas que siguen la misma trayectoria.
    const drops = 2 + Math.floor(rnd() * 3)
    for (let n = 0; n < drops; n++) {
      const d = 0.3 + length + 0.06 + n * (0.045 + rnd() * 0.035)
      const turn = a + bend * (1.1 + n * 0.12) + (rnd() - 0.5) * 0.12
      const x = Math.cos(turn) * d
      const y = Math.sin(turn) * d * 0.96 - 0.1
      if (Math.hypot(x, y) < 0.96) add(x, y, end[2], 0.007 + rnd() ** 2 * 0.021)
    }
  }
  return balls
}

function render(y0, y1) {
  const balls = buildBalls()
  const out = new Uint8Array((y1 - y0) * SIZE * 2)
  const norm = (v) => { const l = Math.hypot(...v); return v.map((c) => c / l) }
  const key = norm([-0.45, 0.75, 0.62])
  const half = norm([key[0], key[1], key[2] + 1])

  for (let py = y0; py < y1; py++) {
    const rowY = 1 - (2 * (py + 0.5)) / SIZE
    const row = balls.filter((b) => Math.abs(b[1] - rowY) < b[3] + 0.16)
    for (let px = 0; px < SIZE; px++) {
      const cx = (2 * (px + 0.5)) / SIZE - 1
      const near = row.filter((b) => Math.abs(b[0] - cx) < b[3] + 0.16)
      if (!near.length) continue
      const field = (x, y, z) => {
        let sum = 0
        for (const b of near) sum += Math.exp(-BLEND * (Math.sqrt((x - b[0]) ** 2 + (y - b[1]) ** 2 + (z - b[2]) ** 2) - b[3]))
        return -Math.log(sum + 1e-12) / BLEND
      }
      let lum = 0, cover = 0
      for (let s = 0; s < SS * SS; s++) {
        const x = cx + (((s % SS) + 0.5) / SS - 0.5) * (2 / SIZE)
        const y = rowY - ((Math.floor(s / SS) + 0.5) / SS - 0.5) * (2 / SIZE)
        let z = 0.45, d = 1
        for (let n = 0; n < 40 && z > -0.4; n++) {
          d = field(x, y, z)
          if (d < 0.0012) break
          z -= Math.max(d * 0.9, 0.002)
        }
        if (d >= 0.004) continue
        const e = 0.0025
        const n = norm([
          field(x + e, y, z) - field(x - e, y, z),
          field(x, y + e, z) - field(x, y - e, z),
          field(x, y, z + e) - field(x, y, z - e),
        ])
        const dot = (v) => n[0] * v[0] + n[1] * v[1] + n[2] * v[2]
        const diffuse = Math.max(0, dot(key) * 0.5 + 0.5)
        const spec = Math.max(0, dot(half)) ** 90
        // Ventana de luz reflejada: da el brillo ancho de un líquido espeso.
        const rx = 2 * n[2] * n[0], ry = 2 * n[2] * n[1]
        const window = Math.max(0, 1 - Math.abs(rx + 0.35) / 0.3) * Math.max(0, 1 - Math.abs(ry - 0.62) / 0.28)
        const rim = (1 - Math.max(0, n[2])) ** 2.2
        const bounce = Math.max(0, -n[1]) * 0.12
        lum += Math.min(1, 0.06 + 0.62 * diffuse ** 1.5 + 0.9 * spec + 0.75 * Math.min(1, window * 1.7) - 0.3 * rim + bounce)
        cover++
      }
      const o = ((py - y0) * SIZE + px) * 2
      out[o] = cover ? Math.round(Math.max(0, lum / cover) * 255) : 0
      out[o + 1] = Math.round((cover / (SS * SS)) * 255)
    }
  }
  return out
}

function png(pixels) {
  const crcTable = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0 })
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data])
    let crc = 0xffffffff
    for (const byte of body) crc = crcTable[(crc ^ byte) & 255] ^ (crc >>> 8)
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length)
    const end = Buffer.alloc(4); end.writeUInt32BE((crc ^ 0xffffffff) >>> 0)
    return Buffer.concat([len, body, end])
  }
  const head = Buffer.alloc(13)
  head.writeUInt32BE(SIZE, 0); head.writeUInt32BE(SIZE, 4)
  head[8] = 8; head[9] = 4
  const stride = SIZE * 2
  const raw = Buffer.alloc((stride + 1) * SIZE)
  for (let y = 0; y < SIZE; y++) {
    raw[y * (stride + 1)] = 2
    for (let x = 0; x < stride; x++) raw[y * (stride + 1) + 1 + x] = (pixels[y * stride + x] - (y ? pixels[(y - 1) * stride + x] : 0)) & 255
  }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))])
}

if (isMainThread) {
  // Deja un par de núcleos libres para no bloquear el equipo.
  const workers = Math.max(1, Math.min(8, availableParallelism() - 2))
  const bands = Array.from({ length: SIZE / 16 }, (_, i) => i * 16)
  const pixels = new Uint8Array(SIZE * SIZE * 2)
  await Promise.all(Array.from({ length: workers }, (_, w) => new Promise((resolve, reject) => {
    const worker = new Worker(fileURLToPath(import.meta.url), { workerData: bands.filter((_, i) => i % workers === w) })
    worker.on('message', ({ y, data }) => pixels.set(data, y * SIZE * 2))
    worker.on('error', reject)
    worker.on('exit', resolve)
  })))
  const file = png(pixels)
  writeFileSync('src/assets/salpicadura.png', file)
  console.log(`salpicadura.png ${SIZE}×${SIZE}, ${(file.length / 1024).toFixed(0)} KB`)
} else {
  for (const y of workerData) parentPort.postMessage({ y, data: render(y, y + 16) })
}
