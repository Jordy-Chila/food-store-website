import { describe, expect, it } from 'vitest'
import { CAPTIONS, PANELS, captionOpacity, cloudShape } from './script'

describe('nube', () => {
  it('se aplasta un 27 % y rebota un 8 %', () => {
    const heights = Array.from({ length: 28 }, (_, i) => cloudShape(222 + i).height)
    expect(Math.min(...heights)).toBeCloseTo(0.73, 10)
    expect(Math.max(...heights)).toBeCloseTo(1.08, 10)
  })
  it('derretida mide 47 % de alto y 160 % de ancho', () => {
    expect(cloudShape(100)).toEqual({ width: 1, height: 1 })
    expect(cloudShape(298).height).toBeCloseTo(0.47, 10)
    expect(cloudShape(425).width).toBeCloseTo(1.6, 10)
  })
})

it('la sombra pesa distinto sobre crema, caramelo y chocolate', () => {
  const shadow = Object.fromEntries(PANELS.map((panel) => [panel.id, panel.shadow]))
  expect(shadow).toMatchObject({ crema: 0.56, caramelo: 0.78, chocolate: 1 })
})

describe('frases', () => {
  it('nunca hay dos a la vez', () => {
    for (let frame = 1; frame <= 425; frame++) expect(CAPTIONS.filter((c) => captionOpacity(frame, c) > 0).length).toBeLessThanOrEqual(1)
  })
  it('cada una está solo sobre su fondo', () => {
    // El fondo sube 1,65 % de pantalla por fotograma: tarda unos 20 en ir del pie de la frase a la galleta.
    PANELS.slice(1).forEach(({ from }, i) => {
      const [before, after] = [PANELS[i].id, PANELS[i + 1].id]
      expect(Math.max(...CAPTIONS.filter((c) => c.panel === before).map((c) => c.to))).toBeLessThanOrEqual(from - 20)
      expect(Math.min(...CAPTIONS.filter((c) => c.panel === after).map((c) => c.from))).toBeGreaterThanOrEqual(from - 14)
    })
  })
})
