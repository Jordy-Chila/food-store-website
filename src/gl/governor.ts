import { clamp } from '../lib/motion'

/** Duración del fotograma, nunca 0 (se divide por ella) ni tan larga como para dar saltos. */
export const frameDelta = (raw: number) => clamp(raw, 0.001, 0.05)

const WARM_UP = 50
const WINDOW = 40
const SLOW = 0.0195

/**
 * Baja la resolución por pasos si el equipo no llega a 60 fps. No sube al ir fluido, para no oscilar.
 * Si ni con el mínimo mejora, el límite es la pantalla (ahorro de energía, 30 Hz): devuelve la nitidez.
 */
export function createGovernor(limit: number) {
  const steps = [1.5, 1.25, 1, 0.75].filter((step) => step < limit)
  let dpr = limit
  let slow = 0
  let total = 0
  let frames = -WARM_UP
  let firstAverage = 0
  let locked = steps.length === 0
  return {
    get dpr() {
      return dpr
    },
    sample(dt: number) {
      if (locked || dt > 0.12) return
      frames++
      if (frames <= 0) return
      total += dt
      if (dt > SLOW) slow++
      if (frames < WINDOW) return
      const average = total / frames
      if (slow > WINDOW * 0.4) {
        firstAverage ||= average
        if (steps.length) dpr = steps.shift()!
        else {
          if (average > firstAverage * 0.85) dpr = limit
          locked = true
        }
      }
      frames = slow = total = 0
    },
  }
}
