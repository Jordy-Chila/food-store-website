/** Cuentas de una factura. Todo en centavos enteros; los precios ya llevan el impuesto dentro. */
export type LineaCuenta = { cantidad: number; precio: number }

export function cuentas(lineas: readonly LineaCuenta[], impuesto: number) {
  const total = lineas.reduce((suma, { cantidad, precio }) => suma + cantidad * precio, 0)
  const base = Math.round(total / (1 + impuesto / 100))
  return { total, base, cuota: total - base }
}

/** La moneda de todo ShopEat, web incluida, se decide aquí: «$4.40». */
const dolares = new Intl.NumberFormat('es-US', { style: 'currency', currency: 'USD' })
export const dinero = (centavos: number) => dolares.format(centavos / 100)

/** «4.40», «4,4», «$4» o «4» a centavos. Devuelve null si no es un precio. */
export function aCentavos(texto: string): number | null {
  const limpio = texto.trim().replace(/[\s$]/g, '').replace(',', '.')
  return /^\d{1,6}(\.\d{1,2})?$/.test(limpio) ? Math.round(Number(limpio) * 100) : null
}
