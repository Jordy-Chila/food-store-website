import { addToBag } from '../cart/store'
import { FLAVORS, LAST } from '../flavor/flavors'
import { stateAt } from '../flavor/mix'
import { flavor, reducedMotion } from '../flavor/store'
import { director, heroCup } from '../gl/director'

const bump = () => window.dispatchEvent(new Event('bolsa:llega'))

/** Añadir a la bolsa: apunta el pedido al instante y lanza el vaso por los aires. */
export function order(index: number, source?: { box: DOMRect; fill: number; floor: number }) {
  addToBag(index)
  if (!director.ready || reducedMotion) return bump()
  const size = source ? source.box.height * source.fill : heroCup.size
  director.queue.push({
    // Desde el hero vuela justo lo que se ve, aunque sea un punto intermedio.
    state: source ? stateAt(index / LAST) : flavor.state,
    from: source
      ? { x: source.box.left + source.box.width / 2, y: source.box.bottom - source.box.height * source.floor - size / 2 }
      : { x: heroCup.x, y: heroCup.y },
    size,
    hero: !source,
    done: bump,
  })
}

export const saborOf = (index: number) => index / (FLAVORS.length - 1)
