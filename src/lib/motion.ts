/** Fórmulas de movimiento compartidas por la escena y la interfaz. */

const BACK = 0.62
const DEPTH = 0.42

/** Profundidad de la capa frontal: la que da justo un 60 % más de velocidad que el fondo (z = 0). */
export const FRONT_Z = (BACK * 0.6) / DEPTH

/** x = (0.62 + 0.42 z) · ancho · (1 − q) */
export const parallaxX = (z: number, ancho: number, q: number) => (BACK + DEPTH * z) * ancho * (1 - q)

/** Amplitud de la ola del borde líquido, en radios del vaso. */
export const WAVE_AMPLITUDE = 0.05

/** Perfil de la ola; el shader del vaso usa la misma expresión con ruido de Perlin. */
export const wave = (a: number, t: number, noise: number) =>
  0.42 * Math.sin(3 * a + 2.3 * t) + 0.24 * Math.sin(6 * a - 3.1 * t) + noise

export type Point = { x: number; y: number }

/** Vuelo parabólico en coordenadas de pantalla (y hacia abajo); `lift` es la altura extra a mitad de camino. */
export const flightAt = (from: Point, to: Point, t: number, lift: number): Point => ({
  x: from.x + (to.x - from.x) * t,
  y: from.y + (to.y - from.y) * t - 4 * lift * t * (1 - t),
})

export const clamp = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const smoothstep = (min: number, max: number, v: number) => {
  const t = clamp((v - min) / (max - min))
  return t * t * (3 - 2 * t)
}
