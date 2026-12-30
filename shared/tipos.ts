import type { Rol } from './permisos.ts'

export const CATEGORIAS = { bebida: 'Bebidas', galleta: 'Galletas', pasteleria: 'Pastelería', otro: 'Otros' } as const
export type Categoria = keyof typeof CATEGORIAS

export type Usuario = { id: number; nombre: string; usuario: string; rol: Rol; factura: boolean; activo: boolean }
export type Yo = { usuario: Usuario | null; primerUso: 'web' | 'consola' | null }

export type Producto = {
  id: number
  /** Solo la tienen los productos que la web dibuja por su cuenta: las seis bebidas, la galleta y la caja. */
  clave: string | null
  nombre: string
  descripcion: string
  categoria: Categoria
  precio: number
  foto: string | null
  /** null: todavía no se ha contado. */
  existencias: number | null
  minimo: number
  visible: boolean
  activo: boolean
  /** La caja sale de otro producto: cuántas unidades gasta y de cuál. */
  sale: { de: number; nombre: string; unidades: number } | null
}

export type ProductoWeb = Pick<Producto, 'id' | 'clave' | 'nombre' | 'descripcion' | 'categoria' | 'precio' | 'foto'> & { disponible: boolean; oculto: boolean }

export type Movimiento = { id: number; producto: string; quien: string; tipo: 'entrada' | 'salida' | 'conteo' | 'venta' | 'anulacion'; cambio: number; queda: number; nota: string; fecha: string }

export const PAGOS = { efectivo: 'Efectivo', tarjeta: 'Tarjeta', transferencia: 'Transferencia' } as const
export type Pago = keyof typeof PAGOS

export type FacturaBreve = { id: number; numero: number; fecha: string; cliente: string; total: number; unidades: number; pago: Pago; anulada: boolean; quien: string }
export type Factura = FacturaBreve & {
  documento: string
  impuesto: number
  motivo: string
  lineas: { producto: number; nombre: string; cantidad: number; precio: number }[]
}

export type Facturado = { id: number; nombre: string; categoria: Categoria; foto: string | null; clave: string | null; precio: number; existencias: number | null; minimo: number; activo: boolean; unidades: number; importe: number }
export type Resumen = { productos: Facturado[]; facturas: number; unidades: number; importe: number }

export type Ajustes = { negocio: string; documento: string; direccion: string; impuesto: number }
