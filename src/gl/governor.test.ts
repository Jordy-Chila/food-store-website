import { describe, expect, it } from 'vitest'
import { createGovernor, frameDelta } from './governor'

const run = (governor: ReturnType<typeof createGovernor>, dt: number, frames: number) => {
  for (let i = 0; i < frames; i++) governor.sample(dt)
}

describe('frameDelta', () => {
  it('nunca devuelve 0: dividir por él vaciaba el vaso', () => {
    expect(frameDelta(0)).toBeGreaterThan(0)
    expect(Number.isFinite(0 / frameDelta(0))).toBe(true)
  })
  it('recorta los parones largos', () => {
    expect(frameDelta(3)).toBe(0.05)
    expect(frameDelta(1 / 60)).toBeCloseTo(1 / 60, 9)
  })
})

describe('createGovernor', () => {
  it('mantiene la resolución a 60 fps', () => {
    const governor = createGovernor(2)
    run(governor, 1 / 60, 1000)
    expect(governor.dpr).toBe(2)
  })
  it('la baja por pasos hasta que va fluido, y ahí se queda', () => {
    const governor = createGovernor(2)
    // Un equipo cuyo tiempo de dibujo depende de los píxeles.
    const cost = () => 0.014 * governor.dpr ** 2
    for (let i = 0; i < 1500; i++) governor.sample(Math.max(1 / 60, cost()))
    expect(governor.dpr).toBe(1)
    run(governor, 1 / 60, 1000)
    expect(governor.dpr).toBe(1)
  })
  it('recupera la nitidez si la pantalla está limitada a 30 y bajarla no sirve de nada', () => {
    const governor = createGovernor(2)
    run(governor, 1 / 30, 2000)
    expect(governor.dpr).toBe(2)
  })
  it('no castiga los tirones de la carga inicial', () => {
    const governor = createGovernor(2)
    run(governor, 0.05, 40)
    run(governor, 1 / 60, 200)
    expect(governor.dpr).toBe(2)
  })
})
