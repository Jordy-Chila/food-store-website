import { dinero } from '../../shared/factura'

const PREPARATION_MINUTES = 15

/** Hora de recogida en formato 24 h: la hora dada más 15 minutos. */
export function pickupTime(now: Date): string {
  const ready = new Date(now.getTime() + PREPARATION_MINUTES * 60_000)
  const two = (n: number) => String(n).padStart(2, '0')
  return `${two(ready.getHours())}:${two(ready.getMinutes())}`
}

export const formatPrice = (value: number) => dinero(Math.round(value * 100))
