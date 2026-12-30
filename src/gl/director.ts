import type { FlavorState } from '../flavor/mix'
import type { Point } from '../lib/motion'

/** Puente entre la interfaz y la escena. La interfaz deja encargos; la escena los dibuja. */
export type CupTile = {
  canvas: HTMLCanvasElement
  state: () => FlavorState
  spin: () => number
  visible: boolean
  /** Parte del alto del lienzo que ocupa el vaso y posición de su base. */
  fill: number
  floor: number
}

export type Flight = { state: FlavorState; from: Point; size: number; hero: boolean; done: () => void }

export const director = {
  ready: false,
  drag: { angle: 0, velocity: 0, held: false },
  pointer: { x: 0, y: 0 },
  tiles: new Set<CupTile>(),
  queue: [] as Flight[],
  quality: 1,
}

export const heroCup = { x: 0, y: 0, size: 0 }

/** Dónde aterriza el vaso: el centro del icono de la bolsa. */
export function bagPoint(): Point {
  const box = document.getElementById('bolsa')?.getBoundingClientRect()
  return box ? { x: box.left + box.width / 2, y: box.top + box.height / 2 } : { x: innerWidth - 40, y: 36 }
}
