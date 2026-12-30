export type Fit = { axis: number; width: number; tries: number }

const MAX_TRIES = 9
const PERFECT = 0.05

/**
 * Busca el ancho de letra (eje `wdth`) con el que un texto mide `target` píxeles.
 * Mide como mucho 9 veces: los dos extremos y hasta siete puntos entre ellos.
 */
export function fitWidth(measure: (axis: number) => number, target: number, min: number, max: number): Fit {
  let tries = 0
  const probe = (axis: number): Fit => ({ axis, width: measure(axis), tries: ++tries })

  let low = probe(min)
  if (low.width >= target) return low
  let high = probe(max)
  if (high.width <= target) return { ...high, tries }

  const error = (fit: Fit) => Math.abs(fit.width - target)
  let best = error(low) < error(high) ? low : high

  while (tries < MAX_TRIES && error(best) > PERFECT) {
    const guess = low.axis + ((target - low.width) / (high.width - low.width)) * (high.axis - low.axis)
    const next = probe(guess)
    if (error(next) < error(best)) best = next
    if (next.width < target) low = next
    else high = next
  }
  return { ...best, tries }
}
