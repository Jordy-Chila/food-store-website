/** El cabezal: decide qué fotograma toca. Distancias en fotogramas, velocidades en fotogramas por segundo. */
export const FRAMES = 425

/** velocidad = 60 × máx(1, (distancia / 60)^1.4) */
export const playheadSpeed = (distance: number) => 60 * Math.max(1, (distance / 60) ** 1.4)

const SLICE = 1 / 240

/** Avanza `dt` segundos hacia el objetivo sin pasarse. Va a trozos para que el resultado no dependa de los fps. */
export function stepPlayhead(position: number, target: number, dt: number): number {
  let left = dt
  while (left > 0 && position !== target) {
    const slice = Math.min(left, SLICE)
    const gap = Math.abs(target - position)
    const move = playheadSpeed(gap) * slice
    if (move >= gap) return target
    position += Math.sign(target - position) * move
    left -= slice
  }
  return position
}

/** Fotograma (de 0 a count − 1) que corresponde a un avance de 0 a 1. */
export const frameAt = (progress: number, count = FRAMES) => Math.min(1, Math.max(0, progress)) * (count - 1)
