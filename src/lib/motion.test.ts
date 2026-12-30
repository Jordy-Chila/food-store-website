import { describe, expect, it } from 'vitest'
import { FRONT_Z, flightAt, parallaxX, wave } from './motion'

describe('parallaxX', () => {
  it('aplica x = (0.62 + 0.42 z) · ancho · (1 − q)', () => {
    expect(parallaxX(0.5, 1000, 0.25)).toBeCloseTo((0.62 + 0.21) * 1000 * 0.75, 9)
  })
  it('deja cada elemento en su sitio cuando q = 1', () => {
    expect(parallaxX(0.3, 1440, 1)).toBe(0)
  })
  it('mueve la capa frontal un 60 % más rápido que la del fondo', () => {
    const front = parallaxX(FRONT_Z, 1000, 0) - parallaxX(FRONT_Z, 1000, 0.5)
    const back = parallaxX(0, 1000, 0) - parallaxX(0, 1000, 0.5)
    expect(front / back).toBeCloseTo(1.6, 9)
  })
})

describe('wave', () => {
  it('aplica 0.42 sin(3a + 2.3t) + 0.24 sin(6a − 3.1t) + ruido', () => {
    const a = 1.1
    const t = 0.7
    const expected = 0.42 * Math.sin(3 * a + 2.3 * t) + 0.24 * Math.sin(6 * a - 3.1 * t) + 0.05
    expect(wave(a, t, 0.05)).toBeCloseTo(expected, 12)
  })
  it('cierra sin costura al dar la vuelta al borde', () => {
    expect(wave(0, 2, 0)).toBeCloseTo(wave(Math.PI * 2, 2, 0), 9)
  })
})

describe('flightAt', () => {
  const from = { x: 100, y: 600 }
  const to = { x: 1300, y: 40 }
  it('sale del vaso y termina en la bolsa', () => {
    expect(flightAt(from, to, 0, 200)).toEqual(from)
    expect(flightAt(from, to, 1, 200)).toEqual(to)
  })
  it('describe una parábola: segunda diferencia vertical constante', () => {
    const y = [0, 0.25, 0.5, 0.75, 1].map((t) => flightAt(from, to, t, 200).y)
    const second = [0, 1, 2].map((i) => y[i + 2] - 2 * y[i + 1] + y[i])
    expect(second[0]).toBeCloseTo(second[1], 6)
    expect(second[1]).toBeCloseTo(second[2], 6)
    expect(second[0]).toBeGreaterThan(0)
  })
})
