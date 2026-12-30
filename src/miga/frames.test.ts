import { describe, expect, it } from 'vitest'
import { FrameLoader, loadOrder, nearestLoaded } from './frames'

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('orden de carga', () => {
  it('cubre todos los fotogramas una sola vez', () => {
    for (const around of [0, 200, 424]) {
      const order = loadOrder(425, around)
      expect(order).toHaveLength(425)
      expect(new Set(order).size).toBe(425)
    }
  })
  it('empieza por el cabezal y sus vecinos, y sigue salteado', () => {
    const order = loadOrder(425, 200)
    expect(order[0]).toBe(200)
    expect(order.slice(0, 25).every((i) => Math.abs(i - 200) <= 12)).toBe(true)
    expect(order.slice(25, 45).every((i) => i % 16 === 0)).toBe(true)
  })
})

describe('fotograma más cercano', () => {
  it('devuelve el exacto, o el que menos se aleja', () => {
    const has = (i: number) => i === 3 || i === 10
    expect(nearestLoaded(has, 10, 425)).toBe(10)
    expect(nearestLoaded(has, 5, 425)).toBe(3)
    expect(nearestLoaded(has, 400, 425)).toBe(10)
    expect(nearestLoaded(() => false, 5, 425)).toBe(-1)
  })
})

describe('cargador', () => {
  it('respeta el máximo de peticiones a la vez y termina con todo', async () => {
    let open = 0
    let peak = 0
    const loader = new FrameLoader({ count: 40, parallel: 6, load: async (i) => { peak = Math.max(peak, ++open); await settle(); open--; return i } })
    loader.focus(20)
    while (loader.loaded < 40) await settle()
    expect(peak).toBe(6)
  })
  it('al mover el cabezal cambia la prioridad', async () => {
    const asked: number[] = []
    const loader = new FrameLoader({ count: 425, parallel: 1, load: async (i) => { asked.push(i); await settle(); return i } })
    loader.focus(0)
    loader.focus(300)
    while (asked.length < 4) await settle()
    expect(asked[0]).toBe(0)
    expect(asked.slice(1, 4).every((i) => Math.abs(i - 300) <= 12)).toBe(true)
    loader.stop()
  })
  it('un fotograma que falla no para la cola y se reintenta hasta tres veces', async () => {
    const tries: Record<number, number> = {}
    const loader = new FrameLoader({ count: 10, parallel: 2, load: async (i) => {
      tries[i] = (tries[i] ?? 0) + 1
      await settle()
      if (i === 4 || (i === 7 && tries[i] < 2)) throw new Error('404')
      return i
    } })
    loader.focus(0)
    for (let i = 0; i < 80; i++) await settle()
    expect(loader.loaded).toBe(9)
    expect(tries[4]).toBe(3)
    expect(tries[7]).toBe(2)
    expect(loader.get(4)).toBeUndefined()
  })
})
