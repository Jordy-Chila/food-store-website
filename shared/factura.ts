/** Cuentas de una factura. Todo en céntimos enteros; los precios ya llevan el impuesto dentro. */
export type LineaCuenta = { cantidad: number; precio: number }

export function cuentas(lineas: readonly LineaCuenta[], impuesto: number) {
  const total = lineas.reduce((suma, { cantidad, precio }) => suma + cantidad * precio, 0)
  const base = Math.round(total / (1 + impuesto / 100))
  return { total, base, cuota: total - base }
}

const euros = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' })
export const dinero = (centimos: number) => euros.format(centimos / 100)

/** «4,40», «4.4» o «4» a céntimos. Devuelve null si no es un precio. */
export function aCentimos(texto: string): number | null {
  const limpio = texto.trim().replace(/\s|€/g, '').replace(',', '.')
  return /^\d{1,6}(\.\d{1,2})?$/.test(limpio) ? Math.round(Number(limpio) * 100) : null
}
