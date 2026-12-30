import { describe, expect, it } from 'vitest'
import { FLAVORS } from './flavors'
import { COLOR_KEYS, hexToRgb, stateAt } from './mix'

const STEPS = 2000

describe('stateAt', () => {
  it('clava cada bebida en su punto del recorrido', () => {
    FLAVORS.forEach((flavor, i) => {
      const state = stateAt(i / (FLAVORS.length - 1))
      expect(state.active).toBe(i)
      expect(state.price).toBeCloseTo(flavor.price, 9)
      COLOR_KEYS.forEach((key) => {
        hexToRgb(flavor.colors[key]).forEach((channel, c) => {
          expect(state.colors[key][c]).toBeCloseTo(channel, 2)
        })
      })
    })
  })

  it('no da saltos en ningún punto', () => {
    let previous = stateAt(0)
    for (let n = 1; n <= STEPS; n++) {
      const next = stateAt(n / STEPS)
      expect(Math.abs(next.travel - previous.travel)).toBeLessThan(0.02)
      COLOR_KEYS.forEach((key) => {
        next.colors[key].forEach((channel, c) => {
          expect(Math.abs(channel - previous.colors[key][c])).toBeLessThan(0.03)
        })
      })
      next.layers.forEach((layer, l) => {
        expect(Math.abs(layer - previous.layers[l])).toBeLessThan(0.02)
      })
      previous = next
    }
  })

  it('es reversible: ida y vuelta dan el mismo estado', () => {
    const there = Array.from({ length: 101 }, (_, n) => JSON.stringify(stateAt(n / 100)))
    const back = Array.from({ length: 101 }, (_, n) => JSON.stringify(stateAt((100 - n) / 100)))
    expect(back.reverse()).toEqual(there)
  })

  it('acota valores fuera de 0 a 1', () => {
    expect(stateAt(-3)).toEqual(stateAt(0))
    expect(stateAt(7)).toEqual(stateAt(1))
  })

  it('reparte los ingredientes hasta llenar el vaso', () => {
    for (let n = 0; n <= 50; n++) {
      expect(stateAt(n / 50).layers.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9)
    }
  })
})

describe('FLAVORS', () => {
  it('trae seis bebidas a 4,40 €', () => {
    expect(FLAVORS.map((f) => f.name)).toEqual(['Matcha', 'Caramelo', 'Fresa', 'Mango', 'Arándano', 'Cacao'])
    expect(FLAVORS.every((f) => f.price === 4.4)).toBe(true)
  })
})
