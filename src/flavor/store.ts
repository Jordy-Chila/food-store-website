import { useSyncExternalStore } from 'react'
import { clamp } from '../lib/motion'
import { stateAt, type FlavorState } from './mix'

/** El único parámetro. Scroll y slider escriben `target`; todo lo demás solo lee. */
const listeners = new Set<(state: FlavorState) => void>()
const activeListeners = new Set<() => void>()

export const reducedMotion =
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

export const flavor = {
  target: 0,
  value: 0,
  state: stateAt(0),
}

export function setSabor(value: number) {
  flavor.target = clamp(value)
}

function publish(value: number) {
  const before = flavor.state.active
  flavor.value = value
  flavor.state = stateAt(value)
  listeners.forEach((listener) => listener(flavor.state))
  if (flavor.state.active !== before) activeListeners.forEach((listener) => listener())
}

/** Coloca el sabor sin animación: al cargar la página a mitad del recorrido. */
export function jumpSabor(value: number) {
  setSabor(value)
  publish(flavor.target)
}

/** Avanza un fotograma hacia el objetivo. Solo suaviza; el recorrido es el mismo en ambos sentidos. */
export function stepSabor(dt: number) {
  const gap = flavor.target - flavor.value
  if (gap === 0) return
  const next = reducedMotion || Math.abs(gap) < 0.00005 ? flavor.target : flavor.value + gap * (1 - Math.exp(-dt * 11))
  publish(next)
}

export function onSabor(listener: (state: FlavorState) => void) {
  listeners.add(listener)
  listener(flavor.state)
  return () => void listeners.delete(listener)
}

const subscribeActive = (listener: () => void) => {
  activeListeners.add(listener)
  return () => void activeListeners.delete(listener)
}

/** Índice de la bebida que manda ahora mismo. Solo vuelve a pintar cuando cambia. */
export const useActive = () => useSyncExternalStore(subscribeActive, () => flavor.state.active)
