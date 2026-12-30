/** Quién puede hacer qué. Lo usa el servidor para decidir y el panel para no enseñar lo que no toca. */
export const ROLES = ['administrador', 'moderador', 'empleado'] as const
export type Rol = (typeof ROLES)[number]

export type Permiso =
  | 'productos' // crear, precio, nombre, retirar
  | 'contenido' // descripción y fotos
  | 'inventario'
  | 'usuarios'
  | 'ajustes'
  | 'facturar'
  | 'anular'

const DE_ROL: Record<Rol, readonly Permiso[]> = {
  administrador: ['productos', 'contenido', 'inventario', 'usuarios', 'ajustes', 'facturar', 'anular'],
  moderador: ['contenido'],
  empleado: ['inventario'],
}

export const QUE_HACE: Record<Rol, string> = {
  administrador: 'Todo: productos, precios, fotos, inventario, usuarios y facturas.',
  moderador: 'Cambia la descripción y la foto de los productos. Nada más.',
  empleado: 'Usa el inventario: cuenta, apunta entradas y salidas.',
}

/** `factura` es el permiso extra que el administrador puede dar a cualquiera sin cambiarle el rol. */
export const puede = (quien: { rol: Rol; factura: boolean }, permiso: Permiso) =>
  DE_ROL[quien.rol].includes(permiso) || (permiso === 'facturar' && quien.factura)
