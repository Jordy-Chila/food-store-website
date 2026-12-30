import { useSyncExternalStore } from 'react'
import type { Extra } from '../catalogo'
import { FLAVORS } from '../flavor/flavors'
import { pickupTime } from '../lib/pickup'
import type { Cookie } from '../miga/cookies'

export type Notice = { id: number; text: string; time: string }
export type CookieBox = { id: number; cookies: Cookie[] }
type Cart = { quantities: number[]; boxes: CookieBox[]; extras: { item: Extra; count: number }[]; pickup: string; notice: Notice | null }

let cart: Cart = { quantities: FLAVORS.map(() => 0), boxes: [], extras: [], pickup: '', notice: null }
const listeners = new Set<() => void>()
let timer: ReturnType<typeof setTimeout> | undefined
let nextId = 1

const update = (patch: Partial<Cart>) => {
  cart = { ...cart, ...patch }
  listeners.forEach((listener) => listener())
}

export function changeQuantity(index: number, delta: number) {
  update({ quantities: cart.quantities.map((n, i) => (i === index ? Math.max(0, n + delta) : n)) })
}

/** Anuncia lo que acaba de entrar y la hora de recogida: ahora + 15 minutos. */
function announce(text: string) {
  const pickup = pickupTime(new Date())
  update({ pickup, notice: { id: nextId++, text, time: pickup } })
  clearTimeout(timer)
  timer = setTimeout(() => update({ notice: null }), 4500)
}

export function addToBag(index: number) {
  changeQuantity(index, 1)
  announce(`${FLAVORS[index].fullName}, en la bolsa`)
}

export function addBox(cookies: Cookie[]) {
  update({ boxes: [...cart.boxes, { id: nextId++, cookies }] })
  announce('Caja de 6 galletas, en la bolsa')
}

export function changeExtra(item: Extra, delta: number) {
  const count = (cart.extras.find((line) => line.item.id === item.id)?.count ?? 0) + delta
  const others = cart.extras.filter((line) => line.item.id !== item.id)
  update({ extras: count > 0 ? [...others, { item, count }].sort((a, b) => a.item.id - b.item.id) : others })
}

export function addExtra(item: Extra) {
  changeExtra(item, 1)
  announce(`${item.name}, en la bolsa`)
  dispatchEvent(new Event('bolsa:llega'))
}

export function removeBox(id: number) {
  update({ boxes: cart.boxes.filter((box) => box.id !== id) })
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
export const useCart = () => useSyncExternalStore(subscribe, () => cart)
