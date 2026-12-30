import { describe, expect, it } from 'vitest'
import { ALL_COOKIES, BOX_SIZE, EMPTY_BOX, cookieName, countCookies, layersOf, placeCookie, removeCookie, type Slot } from './cookies'

const [cookie, other] = ALL_COOKIES

describe('combinaciones', () => {
  it('48 galletas distintas con solo 24 imágenes', () => {
    expect(ALL_COOKIES).toHaveLength(48)
    expect(new Set(ALL_COOKIES.map((c) => layersOf(c).join('+'))).size).toBe(48)
    expect(new Set(ALL_COOKIES.flatMap(layersOf)).size).toBe(24)
    expect(new Set(ALL_COOKIES.map(cookieName)).size).toBe(48)
  })
})

describe('caja', () => {
  it('nunca pasa de 6, aunque se pulse más veces', () => {
    let box: readonly Slot[] = EMPTY_BOX
    for (let i = 0; i < 9; i++) box = placeCookie(box, cookie, i)
    expect(countCookies(box)).toBe(BOX_SIZE)
    expect(box).toHaveLength(BOX_SIZE)
    expect(box.map((slot) => slot!.key)).toEqual([0, 1, 2, 3, 4, 5])
  })
  it('un hueco del medio se vuelve a ocupar sin mover las demás', () => {
    let box: readonly Slot[] = EMPTY_BOX
    for (let i = 0; i < 4; i++) box = placeCookie(box, cookie, i)
    box = removeCookie(box, 1)
    expect(countCookies(box)).toBe(3)
    box = placeCookie(box, other, 9)
    expect(box.map((slot) => slot?.key)).toEqual([0, 9, 2, 3, undefined, undefined])
  })
  it('gira cada galleta entre −15° y 15°', () => {
    expect(placeCookie(EMPTY_BOX, cookie, 0, () => 0)[0]!.turn).toBe(-15)
    expect(placeCookie(EMPTY_BOX, cookie, 0, () => 1)[0]!.turn).toBe(15)
  })
})
