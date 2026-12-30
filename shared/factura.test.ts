import { describe, expect, it } from 'vitest'
import { aCentimos, cuentas } from './factura'

describe('cuentas', () => {
  it('suma en céntimos sin errores de redondeo', () => {
    expect(cuentas([{ cantidad: 3, precio: 440 }, { cantidad: 1, precio: 2300 }], 0)).toEqual({ total: 3620, base: 3620, cuota: 0 })
  })
  it('saca el impuesto de dentro del precio, y base más impuesto dan el total', () => {
    expect(cuentas([{ cantidad: 1, precio: 1100 }], 10)).toEqual({ total: 1100, base: 1000, cuota: 100 })
    for (let precio = 1; precio < 500; precio += 7) {
      const { total, base, cuota } = cuentas([{ cantidad: 3, precio }], 21)
      expect(base + cuota).toBe(total)
    }
  })
})

describe('aCentimos', () => {
  it('entiende coma, punto y euros', () => expect(['4,40', '4.4', ' 4 € ', '0,05'].map(aCentimos)).toEqual([440, 440, 400, 5]))
  it('rechaza lo que no es un precio', () => expect(['', 'gratis', '-3', '4,405', '1.000,50'].map(aCentimos)).toEqual([null, null, null, null, null]))
})
