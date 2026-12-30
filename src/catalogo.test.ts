import { describe, expect, it } from 'vitest'
import type { ProductoWeb } from '../shared/tipos'
import { applyCatalog, shop } from './catalogo'
import { canOrder, FLAVORS } from './flavor/flavors'

const product = (patch: Partial<ProductoWeb>): ProductoWeb => ({ id: 1, clave: null, nombre: 'X', descripcion: '', categoria: 'otro', precio: 100, foto: null, disponible: true, oculto: false, ...patch })

describe('catálogo', () => {
  it('sin servidor, todo se puede pedir con el precio de siempre', () => {
    expect(FLAVORS.every(canOrder)).toBe(true)
    expect(shop).toMatchObject({ boxPrice: 23, boxAvailable: true, extras: [] })
  })
  it('precio, descripción y agotado salen del panel', () => {
    applyCatalog([
      product({ clave: 'fresa', precio: 525, descripcion: 'Nueva', disponible: false }),
      product({ clave: 'caja', precio: 2600, disponible: false }),
      product({ clave: 'galleta', precio: 450 }),
      product({ id: 9, nombre: 'Limonada', categoria: 'bebida', precio: 310 }),
      product({ id: 10, nombre: 'Bizcocho', categoria: 'pasteleria' }),
    ])
    const fresa = FLAVORS.find((item) => item.id === 'fresa')!
    expect([fresa.price, fresa.description, canOrder(fresa)]).toEqual([5.25, 'Nueva', false])
    expect(shop).toMatchObject({ boxPrice: 26, boxAvailable: false })
    expect(shop.extras.map((item) => [item.name, item.drink, item.price])).toEqual([['Limonada', true, 3.1], ['Bizcocho', false, 1]])
  })
})
