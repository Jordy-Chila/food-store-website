import { describe, expect, it } from 'vitest'
import { FRAMES, frameAt, playheadSpeed, stepPlayhead } from './playhead'

const run = (from: number, to: number, fps = 60) => {
  let position = from
  let seconds = 0
  while (position !== to && seconds < 10) {
    position = stepPlayhead(position, to, 1 / fps)
    seconds += 1 / fps
  }
  return seconds
}

describe('cabezal', () => {
  it('nunca baja de 60 fotogramas por segundo', () => {
    expect(playheadSpeed(0)).toBe(60)
    expect(playheadSpeed(60)).toBe(60)
  })
  it('acelera con (distancia / 60)^1.4', () => {
    expect(playheadSpeed(120)).toBeCloseTo(60 * 2 ** 1.4, 10)
    expect(playheadSpeed(425)).toBeCloseTo(60 * (425 / 60) ** 1.4, 10)
  })
  it('llega justo al objetivo en los dos sentidos y no se pasa', () => {
    for (const [from, to] of [[0, 424], [424, 0], [10, 10.4]]) {
      let position = from
      for (let i = 0; i < 400; i++) {
        const next = stepPlayhead(position, to, 1 / 60)
        expect(Math.abs(to - next)).toBeLessThanOrEqual(Math.abs(to - position))
        position = next
      }
      expect(position).toBe(to)
    }
  })
  it('tarda lo mismo a 30, 60 y 120 fps', () => {
    expect(Math.abs(run(0, 424, 30) - run(0, 424, 120))).toBeLessThan(0.05)
    expect(Math.abs(run(0, 424, 60) - run(0, 424, 120))).toBeLessThan(0.03)
  })
  it('convierte el avance del scroll en fotograma sin salirse', () => {
    expect(frameAt(-1)).toBe(0)
    expect(frameAt(0.5)).toBe((FRAMES - 1) / 2)
    expect(frameAt(3)).toBe(FRAMES - 1)
  })
})
