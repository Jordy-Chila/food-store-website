import * as THREE from 'three'

/**
 * Doce formas (dos por bebida) sobre la misma malla de esfera, guardadas en una textura.
 * Como comparten vértices, el shader puede transformar una fruta en la siguiente.
 */
const COLS = 56
const ROWS = 34
const WIDTH = (COLS + 1) * (ROWS + 1)

type V3 = [number, number, number]
type Shape = (phi: number, v: number) => V3

const { sin, cos, abs, exp, PI, max, min, sign } = Math
const dir = (phi: number, v: number): V3 => [sin(v) * sin(phi), cos(v), sin(v) * cos(phi)]
const bell = (x: number, width: number) => exp(-((x / width) ** 2))

const box = (n: number, scale: V3): Shape => (phi, v) => {
  const [x, y, z] = dir(phi, v)
  const k = (abs(x) ** n + abs(y) ** n + abs(z) ** n) ** (-1 / n)
  return [x * k * scale[0], y * k * scale[1], z * k * scale[2]]
}

const leaf = (width: number, bend: number, twist: number): Shape => (phi, v) => {
  const u = v / PI
  const y = 1 - 2 * u
  const half = width * max(sin(PI * u), 0) ** 0.8 * (1 - 0.28 * y)
  const x = half * sin(phi)
  const z = 0.035 * cos(phi) * sin(PI * u) + abs(x) * 0.42 + bend * y * y
  const t = y * twist
  return [x * cos(t) - z * sin(t), y * 1.12, x * sin(t) + z * cos(t)]
}

/** Borde de las hojitas de la fresa; el shader usa la misma curva para pintarlas de verde. */
const calyx = (phi: number) => 0.34 + 0.5 * abs(cos(phi * 3)) ** 1.6

const strawberry: Shape = (phi, v) => {
  const y = cos(v)
  const radius = 0.8 * max(sin(v), 0) ** 0.86 * (1 + 0.1 * y)
  // Las hojitas se despegan poco a poco desde su borde: un escalón brusco rompería la malla.
  const inside = min(1, max(0, (calyx(phi) - v) / 0.18))
  const lift = 0.1 * inside * inside * (3 - 2 * inside)
  const r = radius + lift * 0.7 * min(1, v * 5)
  return [r * sin(phi), (y > 0 ? y * 0.66 : y * 1.12) - 0.16 * bell(v, 0.4) + lift, r * cos(phi)]
}

const SHAPES: Shape[] = [
  leaf(0.5, 0.2, 0.25),
  leaf(0.36, -0.28, 0.9),
  box(7, [0.62, 0.62, 0.62]),
  box(4.5, [0.8, 0.4, 0.56]),
  strawberry,
  (phi, v) => {
    const p = strawberry(phi, v)
    return [p[0], p[1], max(p[2], -0.04)]
  },
  (phi, v) => {
    const [x, y, z] = dir(phi, v)
    return [x * 0.72 + 0.16 * y * y - 0.05, y * 0.98, z * 0.62]
  },
  (phi, v) => {
    const [x, y, z] = dir(phi, v)
    return [x * 0.82, y * 0.82, min(z * 0.82, 0.1)]
  },
  (phi, v) => {
    const [x, y, z] = dir(phi, v)
    const crown = 0.1 * bell(v - 0.44, 0.1) * (0.45 + 0.55 * cos(phi * 5))
    const r = 0.76 + crown
    return [x * r, y * r * 0.9 - 0.2 * bell(v, 0.3), z * r]
  },
  (phi, v) => {
    const y = 1 - (2 * v) / PI
    const flower = min(1, max(0, (y + 0.5) * 6)) * max(sin(v), 0) ** 0.4
    const bump = abs(sin(y * 10.5)) * (0.55 + 0.45 * cos(phi * 5 + Math.floor((y * 10.5) / PI) * 2.2))
    const r = max(0.035 * min(1, sin(v) * 8), flower * (0.17 + 0.15 * bump) * (1 - 0.35 * y))
    return [r * sin(phi) + 0.08 * y * y, y * 1.2, r * cos(phi)]
  },
  (phi, v) => {
    const [, y] = dir(phi, v)
    const r = max(sin(v), 0) ** 0.82
    const ridge = 1 + 0.03 * cos(phi * 9)
    return [r * sin(phi) * 0.54 * ridge + 0.1 * y * y, y * 0.92, r * cos(phi) * 0.36 * ridge]
  },
  (phi, v) => {
    const p = box(9, [0.78, 0.78, 0.2])(phi, v)
    const raised = max(abs(p[0]), abs(p[1])) < 0.52 ? 0.055 : 0
    return [p[0], p[1], p[2] + sign(p[2]) * raised]
  },
]

export function createFruitGeometry() {
  const directions = new Float32Array(WIDTH * 3)
  const ids = new Float32Array(WIDTH)
  const index: number[] = []
  const data = new Float32Array(WIDTH * SHAPES.length * 2 * 4)

  for (let row = 0; row <= ROWS; row++) {
    for (let col = 0; col <= COLS; col++) {
      const id = row * (COLS + 1) + col
      const phi = (col / COLS) * PI * 2
      const v = (row / ROWS) * PI
      directions.set(dir(phi, v), id * 3)
      ids[id] = id
      if (row < ROWS && col < COLS) {
        const below = id + COLS + 1
        index.push(id, below, id + 1, id + 1, below, below + 1)
      }
      SHAPES.forEach((shape, s) => {
        const safe = min(PI - 0.03, max(0.03, v))
        const e = 0.012
        const p = shape(phi, v)
        const [a, b, c, d] = [shape(phi, safe + e), shape(phi, safe - e), shape(phi + e, safe), shape(phi - e, safe)]
        const dv = [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
        const dp = [c[0] - d[0], c[1] - d[1], c[2] - d[2]]
        const n = [dv[1] * dp[2] - dv[2] * dp[1], dv[2] * dp[0] - dv[0] * dp[2], dv[0] * dp[1] - dv[1] * dp[0]]
        const len = Math.hypot(n[0], n[1], n[2]) || 1
        data.set([...p, 0], (s * 2 * WIDTH + id) * 4)
        data.set([n[0] / len, n[1] / len, n[2] / len, 0], ((s * 2 + 1) * WIDTH + id) * 4)
      })
    }
  }

  const shapes = new THREE.DataTexture(data, WIDTH, SHAPES.length * 2, THREE.RGBAFormat, THREE.FloatType)
  shapes.minFilter = shapes.magFilter = THREE.NearestFilter
  shapes.needsUpdate = true

  const geometry = new THREE.InstancedBufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(directions, 3))
  geometry.setAttribute('aId', new THREE.BufferAttribute(ids, 1))
  geometry.setIndex(index)
  return { geometry, shapes }
}
