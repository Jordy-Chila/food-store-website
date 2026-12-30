import { describe, expect, it } from 'vitest'
import { fitWidth } from './fitWidth'

/** Imita una fuente variable: el ancho crece con el eje, pero no en línea recta. */
const fakeFont = (letters: number) => {
  let calls = 0
  const measure = (axis: number) => {
    calls++
    return letters * (18 + axis * 0.42 + Math.max(0, axis - 100) * 0.11)
  }
  return { measure, calls: () => calls }
}

describe('fitWidth', () => {
  it('no usa más de 9 intentos', () => {
    const font = fakeFont(6)
    const fit = fitWidth(font.measure, 330, 50, 150)
    expect(font.calls()).toBeLessThanOrEqual(9)
    expect(fit.tries).toBe(font.calls())
  })

  it('deja MATCHA (6 letras) y ARÁNDANO (8 letras) en el mismo ancho', () => {
    const matcha = fitWidth(fakeFont(6).measure, 380, 50, 150)
    const arandano = fitWidth(fakeFont(8).measure, 380, 50, 150)
    expect(Math.abs(matcha.width - arandano.width)).toBeLessThan(0.5)
    expect(matcha.axis).toBeGreaterThan(arandano.axis)
  })

  it('devuelve el extremo más cercano si el objetivo no cabe en el rango', () => {
    expect(fitWidth(fakeFont(5).measure, 5000, 50, 150).axis).toBe(150)
    expect(fitWidth(fakeFont(8).measure, 10, 50, 150).axis).toBe(50)
  })
})
