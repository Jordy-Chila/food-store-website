import { describe, expect, it } from 'vitest'
import { pickupTime } from './pickup'

describe('pickupTime', () => {
  it('suma 15 minutos a la hora actual', () => {
    expect(pickupTime(new Date(2026, 11, 29, 16, 50))).toBe('17:05')
  })
  it('pasa de medianoche sin romperse', () => {
    expect(pickupTime(new Date(2026, 11, 31, 23, 50))).toBe('00:05')
  })
  it('usa siempre dos cifras', () => {
    expect(pickupTime(new Date(2026, 11, 29, 8, 47))).toBe('09:02')
  })
})
