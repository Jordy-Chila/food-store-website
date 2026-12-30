import { randomBytes } from 'node:crypto'
import { createReadStream, existsSync, rmSync, writeFileSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { join } from 'node:path'
import { cuentas, dinero } from '../shared/factura.ts'
import { puede, ROLES, type Permiso, type Rol } from '../shared/permisos.ts'
import { CATEGORIAS, PAGOS, type Ajustes, type Factura, type FacturaBreve, type Movimiento, type Producto, type ProductoWeb, type Resumen, type Usuario, type Yo } from '../shared/tipos.ts'
import { cifrar, coincide, huella, nuevoTestigo } from './claves.ts'
import type { Datos } from './datos.ts'

const GALLETA = 'shopeat_sesion'
const HORAS = 12
const FOTO_MAXIMA = 5 * 1024 * 1024
const TIPOS_FOTO: Record<string, string> = { webp: 'image/webp', jpg: 'image/jpeg', png: 'image/png' }

/** Un fallo que se le puede contar tal cual a quien usa el panel. */
class Fallo extends Error {
  estado: number
  constructor(estado: number, mensaje: string) {
    super(mensaje)
    this.estado = estado
  }
}

type Contexto = { req: IncomingMessage; res: ServerResponse; url: URL; id: number; quien: Usuario; cuerpo: () => Promise<Record<string, unknown>> }
type Ruta = [metodo: string, camino: RegExp, quien: 'todos' | 'equipo' | Permiso | Permiso[], accion: (c: Contexto) => unknown]

async function leer(req: IncomingMessage, maximo: number) {
  if (Number(req.headers['content-length'] ?? 0) > maximo) throw new Fallo(413, 'El archivo pesa demasiado.')
  const partes: Buffer[] = []
  let largo = 0
  for await (const parte of req) {
    largo += (parte as Buffer).length
    if (largo > maximo) throw new Fallo(413, 'El archivo pesa demasiado.')
    partes.push(parte as Buffer)
  }
  return Buffer.concat(partes)
}

function texto(valor: unknown, campo: string, minimo: number, maximo: number) {
  const limpio = typeof valor === 'string' ? valor.trim() : ''
  if (limpio.length < minimo) throw new Fallo(400, minimo === 1 ? `Falta ${campo}.` : `${campo[0].toUpperCase()}${campo.slice(1)}: escribe al menos ${minimo} caracteres.`)
  if (limpio.length > maximo) throw new Fallo(400, `${campo[0].toUpperCase()}${campo.slice(1)}: como mucho ${maximo} caracteres.`)
  return limpio
}
function entero(valor: unknown, campo: string, minimo: number, maximo: number) {
  if (!Number.isInteger(valor) || (valor as number) < minimo || (valor as number) > maximo) throw new Fallo(400, `Revisa ${campo}: tiene que ser un número entre ${minimo} y ${maximo}.`)
  return valor as number
}
function uno<T extends string>(valor: unknown, campo: string, lista: readonly T[]) {
  if (!lista.includes(valor as T)) throw new Fallo(400, `Elige ${campo}.`)
  return valor as T
}
const clave = (valor: unknown) => {
  if (typeof valor !== 'string' || valor.length < 10) throw new Fallo(400, 'La contraseña necesita al menos 10 caracteres.')
  if (valor.length > 200) throw new Fallo(400, 'La contraseña es demasiado larga.')
  return valor
}
const nombreDeUsuario = (valor: unknown) => {
  const limpio = texto(valor, 'el usuario', 3, 30).toLowerCase()
  if (!/^[a-z0-9._-]+$/.test(limpio)) throw new Fallo(400, 'El usuario solo puede llevar letras sin tilde, números, punto, guion y guion bajo.')
  return limpio
}
const fechaDe = (valor: string | null, siNo: string) => {
  if (!valor) return siNo
  const fecha = new Date(valor)
  if (Number.isNaN(fecha.getTime())) throw new Fallo(400, 'La fecha no es válida.')
  return fecha.toISOString()
}

/** Se mira el contenido, no el nombre ni lo que diga el navegador. */
function tipoDeFoto(datos: Buffer) {
  if (datos.subarray(0, 4).toString('latin1') === 'RIFF' && datos.subarray(8, 12).toString('latin1') === 'WEBP') return 'webp'
  if (datos.length > 3 && datos[0] === 0xff && datos[1] === 0xd8 && datos[2] === 0xff) return 'jpg'
  if (datos.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png'
  throw new Fallo(400, 'Esa imagen no se puede usar. Prueba con una foto JPG, PNG o WebP.')
}

type FilaUsuario = { id: number; nombre: string; usuario: string; clave: string; rol: Rol; factura: number; activo: number }
const comoUsuario = ({ id, nombre, usuario, rol, factura, activo }: FilaUsuario): Usuario => ({ id, nombre, usuario, rol, factura: factura === 1, activo: activo === 1 })

type FilaProducto = Omit<Producto, 'visible' | 'activo' | 'sale' | 'foto'> & { foto: string | null; visible: number; activo: number; sale_de: number | null; sale_unidades: number | null; base_nombre: string | null; base_existencias: number | null }
const PRODUCTOS = 'SELECT p.*, b.nombre AS base_nombre, b.existencias AS base_existencias FROM productos p LEFT JOIN productos b ON b.id = p.sale_de'
const quedan = (f: Pick<FilaProducto, 'sale_de' | 'sale_unidades' | 'existencias' | 'base_existencias'>) =>
  f.sale_de === null ? f.existencias : f.base_existencias === null ? null : Math.floor(f.base_existencias / f.sale_unidades!)
const comoProducto = (f: FilaProducto): Producto => ({
  id: f.id, clave: f.clave, nombre: f.nombre, descripcion: f.descripcion, categoria: f.categoria, precio: f.precio,
  foto: f.foto && `/fotos/${f.foto}`, existencias: quedan(f), minimo: f.sale_de === null ? f.minimo : 0, visible: f.visible === 1, activo: f.activo === 1,
  sale: f.sale_de === null ? null : { de: f.sale_de, nombre: f.base_nombre!, unidades: f.sale_unidades! },
})

export type Opciones = {
  /** Permite crear el primer administrador desde el navegador, y solo desde este mismo equipo. Nunca en producción. */
  primerUsoWeb?: boolean
}

export function crearApi(datos: Datos, { primerUsoWeb = false }: Opciones = {}) {
  const { uno: fila, todos, hacer, junto } = datos
  const ahora = () => new Date().toISOString()

  // --- Sesión ---------------------------------------------------------------
  const fallos = new Map<string, { veces: number; hasta: number }>()
  const LIMITES = [[5, 'cuenta'], [40, 'equipo']] as const
  const llaves = (req: IncomingMessage, usuario: string) => [`cuenta ${req.socket.remoteAddress} ${usuario}`, `equipo ${req.socket.remoteAddress}`]
  const frenar = (llave: string, limite: number) => {
    const visto = fallos.get(llave)
    if (visto && visto.hasta < Date.now()) fallos.delete(llave)
    else if (visto && visto.veces >= limite) throw new Fallo(429, `Demasiados intentos. Espera ${Math.ceil((visto.hasta - Date.now()) / 60_000)} minutos y vuelve a probar.`)
  }
  const apuntarFallo = (llave: string) => fallos.set(llave, { veces: (fallos.get(llave)?.veces ?? 0) + 1, hasta: Date.now() + 10 * 60_000 })

  const testigoDe = (req: IncomingMessage) => req.headers.cookie?.split(/;\s*/).find((par) => par.startsWith(`${GALLETA}=`))?.slice(GALLETA.length + 1)
  const quienEs = (req: IncomingMessage) => {
    const testigo = testigoDe(req)
    if (!testigo) return null
    const f = fila<FilaUsuario>('SELECT u.* FROM sesiones s JOIN usuarios u ON u.id = s.usuario_id WHERE s.huella = ? AND s.expira > ? AND u.activo = 1', huella(testigo), Date.now())
    return f ? comoUsuario(f) : null
  }
  const ponerGalleta = (req: IncomingMessage, res: ServerResponse, valor: string, segundos: number) => {
    const segura = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : ''
    res.setHeader('Set-Cookie', `${GALLETA}=${valor}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${segundos}${segura}`)
  }
  const abrirSesion = (req: IncomingMessage, res: ServerResponse, usuarioId: number) => {
    const testigo = nuevoTestigo()
    hacer('DELETE FROM sesiones WHERE expira < ?', Date.now())
    hacer('INSERT INTO sesiones (huella, usuario_id, expira) VALUES (?, ?, ?)', huella(testigo), usuarioId, Date.now() + HORAS * 3_600_000)
    ponerGalleta(req, res, testigo, HORAS * 3600)
  }
  const cerrarSesiones = (usuarioId: number, menos = '') => hacer('DELETE FROM sesiones WHERE usuario_id = ? AND huella <> ?', usuarioId, menos)

  const sinUsuarios = () => !fila('SELECT id FROM usuarios LIMIT 1')
  const esteEquipo = (req: IncomingMessage) =>
    /^(::1|127\.|::ffff:127\.)/.test(req.socket.remoteAddress ?? '') && /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host ?? '') && !req.headers['x-forwarded-for'] && !req.headers.forwarded
  const puedeEstrenar = (req: IncomingMessage) => primerUsoWeb && esteEquipo(req)

  const nuevoUsuario = (nombre: string, usuario: string, cifrada: string, rol: Rol, factura: boolean) => {
    if (fila('SELECT id FROM usuarios WHERE usuario = ?', usuario)) throw new Fallo(409, `Ya hay alguien con el usuario «${usuario}».`)
    return Number(hacer('INSERT INTO usuarios (nombre, usuario, clave, rol, factura, creado) VALUES (?, ?, ?, ?, ?, ?)', nombre, usuario, cifrada, rol, factura ? 1 : 0, ahora()).lastInsertRowid)
  }
  const usuarioPorId = (id: number) => comoUsuario(fila<FilaUsuario>('SELECT * FROM usuarios WHERE id = ?', id)!)

  // --- Productos y existencias ----------------------------------------------
  const productoPorId = (id: number) => {
    const f = fila<FilaProducto>(`${PRODUCTOS} WHERE p.id = ?`, id)
    if (!f) throw new Fallo(404, 'Ese producto ya no existe.')
    return f
  }
  const mover = (productoId: number, cambio: number, tipo: Movimiento['tipo'], quien: number, nota = '', factura: number | null = null) => {
    const f = productoPorId(productoId)
    const queda = (f.existencias ?? 0) + cambio
    if (queda < 0) throw new Fallo(409, `Solo quedan ${f.existencias} de «${f.nombre}».`)
    hacer('UPDATE productos SET existencias = ? WHERE id = ?', queda, productoId)
    hacer('INSERT INTO movimientos (producto_id, usuario_id, factura_id, tipo, cambio, queda, nota, fecha) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', productoId, quien, factura, tipo, cambio, queda, nota, ahora())
  }

  const leerAjustes = (): Ajustes => {
    const guardados = Object.fromEntries(todos<{ clave: string; valor: string }>('SELECT * FROM ajustes').map((a) => [a.clave, a.valor]))
    return { negocio: guardados.negocio ?? 'ShopEat', documento: guardados.documento ?? '', direccion: guardados.direccion ?? '', impuesto: Number(guardados.impuesto ?? 0) }
  }

  // --- Facturas ---------------------------------------------------------------
  type FilaFactura = { id: number; numero: number; fecha: string; cliente: string; documento: string; total: number; unidades: number; pago: FacturaBreve['pago']; anulada: string | null; quien: string; impuesto: number; motivo: string }
  const FACTURAS = 'SELECT f.*, u.nombre AS quien, (SELECT SUM(cantidad) FROM lineas WHERE factura_id = f.id) AS unidades FROM facturas f JOIN usuarios u ON u.id = f.usuario_id'
  const breve = (f: FilaFactura): FacturaBreve => ({ id: f.id, numero: f.numero, fecha: f.fecha, cliente: f.cliente, total: f.total, unidades: f.unidades, pago: f.pago, anulada: f.anulada !== null, quien: f.quien })
  const facturaPorId = (id: number): Factura => {
    const f = fila<FilaFactura>(`${FACTURAS} WHERE f.id = ?`, id)
    if (!f) throw new Fallo(404, 'Esa factura no existe.')
    return { ...breve(f), documento: f.documento, impuesto: f.impuesto, motivo: f.motivo, lineas: todos('SELECT producto_id AS producto, nombre, cantidad, precio FROM lineas WHERE factura_id = ? ORDER BY id', id) }
  }

  const rutas: Ruta[] = [
    ['GET', /^\/api\/yo$/, 'todos', ({ req }): Yo => ({ usuario: quienEs(req), primerUso: sinUsuarios() ? (puedeEstrenar(req) ? 'web' : 'consola') : null })],

    ['POST', /^\/api\/entrar$/, 'todos', async ({ req, res, cuerpo }) => {
      const { usuario, clave: escrita } = await cuerpo()
      const nombre = String(usuario ?? '').trim().toLowerCase().slice(0, 60)
      const suyas = llaves(req, nombre)
      LIMITES.forEach(([limite], i) => frenar(suyas[i], limite))
      const f = fila<FilaUsuario>('SELECT * FROM usuarios WHERE usuario = ? AND activo = 1', nombre)
      if (!(await coincide(String(escrita ?? '').slice(0, 200), f?.clave))) {
        suyas.forEach(apuntarFallo)
        throw new Fallo(401, 'El usuario o la contraseña no coinciden.')
      }
      fallos.delete(suyas[0])
      abrirSesion(req, res, f!.id)
      return comoUsuario(f!)
    }],

    ['POST', /^\/api\/salir$/, 'todos', ({ req, res }) => {
      const testigo = testigoDe(req)
      if (testigo) hacer('DELETE FROM sesiones WHERE huella = ?', huella(testigo))
      ponerGalleta(req, res, '', 0)
    }],

    ['POST', /^\/api\/primer-uso$/, 'todos', async ({ req, res, cuerpo }) => {
      const no = new Fallo(403, 'La primera cuenta ya está creada, o hay que crearla desde el servidor con «npm run crear-admin».')
      if (!sinUsuarios() || !puedeEstrenar(req)) throw no
      const d = await cuerpo()
      const [nombre, usuario, cifrada] = [texto(d.nombre, 'tu nombre', 1, 60), nombreDeUsuario(d.usuario), await cifrar(clave(d.clave))]
      const id = junto(() => {
        if (!sinUsuarios()) throw no
        return nuevoUsuario(nombre, usuario, cifrada, 'administrador', true)
      })
      abrirSesion(req, res, id)
      return usuarioPorId(id)
    }],

    ['POST', /^\/api\/mi-clave$/, 'equipo', async ({ req, quien, cuerpo }) => {
      const d = await cuerpo()
      const llave = `clave ${quien.id}`
      frenar(llave, 5)
      if (!(await coincide(String(d.actual ?? ''), fila<FilaUsuario>('SELECT clave FROM usuarios WHERE id = ?', quien.id)!.clave))) {
        apuntarFallo(llave)
        throw new Fallo(400, 'La contraseña actual no es correcta.')
      }
      hacer('UPDATE usuarios SET clave = ? WHERE id = ?', await cifrar(clave(d.nueva)), quien.id)
      cerrarSesiones(quien.id, huella(testigoDe(req)!))
    }],

    ['GET', /^\/api\/catalogo$/, 'todos', (): ProductoWeb[] =>
      todos<FilaProducto>(`${PRODUCTOS} WHERE p.clave IS NOT NULL OR (p.activo = 1 AND p.visible = 1) ORDER BY p.id`).map((f) => {
        const { id, clave: suya, nombre, descripcion, categoria, precio, foto, existencias, activo, visible } = comoProducto(f)
        return { id, clave: suya, nombre, descripcion, categoria, precio, foto, disponible: activo && visible && existencias !== 0, oculto: !activo || !visible }
      })],

    ['GET', /^\/api\/productos$/, 'equipo', () => todos<FilaProducto>(`${PRODUCTOS} ORDER BY p.activo DESC, p.id`).map(comoProducto)],

    ['POST', /^\/api\/productos$/, 'productos', async ({ cuerpo }) => {
      const d = await cuerpo()
      const { lastInsertRowid } = hacer('INSERT INTO productos (nombre, descripcion, categoria, precio, minimo, visible) VALUES (?, ?, ?, ?, ?, ?)',
        texto(d.nombre, 'el nombre', 1, 60), texto(d.descripcion ?? '', 'la descripción', 0, 400), uno(d.categoria, 'la categoría', Object.keys(CATEGORIAS)), entero(d.precio, 'el precio', 0, 100_000_000), entero(d.minimo ?? 5, 'el aviso de existencias', 0, 100_000), d.visible === false ? 0 : 1)
      return comoProducto(productoPorId(Number(lastInsertRowid)))
    }],

    ['PATCH', /^\/api\/productos\/(\d+)$/, ['productos', 'contenido'], async ({ id, quien, cuerpo }) => {
      const f = productoPorId(id)
      const d = await cuerpo()
      const cambios: [string, string | number][] = []
      if ('descripcion' in d) cambios.push(['descripcion', texto(d.descripcion, 'la descripción', 0, 400)])
      const resto = Object.keys(d).filter((campo) => campo !== 'descripcion')
      if (resto.length && !puede(quien, 'productos')) throw new Fallo(403, 'Tu rol solo puede cambiar la descripción y la foto.')
      if ('nombre' in d) {
        const nombre = texto(d.nombre, 'el nombre', 1, 60)
        if (nombre !== f.nombre && f.clave && f.categoria === 'bebida') throw new Fallo(400, 'El nombre de esta bebida va dibujado en la escena 3D de la web. Para usar otro nombre, retírala y crea un producto nuevo.')
        cambios.push(['nombre', nombre])
      }
      if ('categoria' in d) {
        const categoria = uno(d.categoria, 'la categoría', Object.keys(CATEGORIAS))
        if (categoria !== f.categoria && f.clave) throw new Fallo(400, 'Este producto tiene su sitio fijo en la web, así que su categoría no se cambia.')
        cambios.push(['categoria', categoria])
      }
      if ('precio' in d) cambios.push(['precio', entero(d.precio, 'el precio', 0, 100_000_000)])
      if ('minimo' in d) cambios.push(['minimo', entero(d.minimo, 'el aviso de existencias', 0, 100_000)])
      for (const campo of ['visible', 'activo']) if (campo in d) cambios.push([campo, d[campo] ? 1 : 0])
      if (cambios.length) hacer(`UPDATE productos SET ${cambios.map(([campo]) => `${campo} = ?`).join(', ')} WHERE id = ?`, ...cambios.map(([, valor]) => valor), id)
      return comoProducto(productoPorId(id))
    }],

    ['PUT', /^\/api\/productos\/(\d+)\/foto$/, 'contenido', async ({ req, id }) => {
      const antes = productoPorId(id).foto
      const imagen = await leer(req, FOTO_MAXIMA)
      const nombre = `${randomBytes(16).toString('hex')}.${tipoDeFoto(imagen)}`
      if (datos.fotos) writeFileSync(join(datos.fotos, nombre), imagen)
      hacer('UPDATE productos SET foto = ? WHERE id = ?', nombre, id)
      if (datos.fotos && antes) rmSync(join(datos.fotos, antes), { force: true })
      return comoProducto(productoPorId(id))
    }],

    ['DELETE', /^\/api\/productos\/(\d+)\/foto$/, 'contenido', ({ id }) => {
      const antes = productoPorId(id).foto
      hacer('UPDATE productos SET foto = NULL WHERE id = ?', id)
      if (datos.fotos && antes) rmSync(join(datos.fotos, antes), { force: true })
      return comoProducto(productoPorId(id))
    }],

    ['GET', /^\/api\/movimientos$/, 'inventario', ({ url }): Movimiento[] => {
      const producto = Number(url.searchParams.get('producto')) || 0
      return todos(`SELECT m.id, p.nombre AS producto, u.nombre AS quien, m.tipo, m.cambio, m.queda, m.nota, m.fecha FROM movimientos m JOIN productos p ON p.id = m.producto_id JOIN usuarios u ON u.id = m.usuario_id WHERE ? IN (0, m.producto_id) ORDER BY m.id DESC LIMIT 60`, producto)
    }],

    ['POST', /^\/api\/movimientos$/, 'inventario', async ({ quien, cuerpo }) => {
      const d = await cuerpo()
      const tipo = uno(d.tipo, 'qué quieres apuntar', ['entrada', 'salida', 'conteo'])
      const cantidad = entero(d.cantidad, 'la cantidad', tipo === 'conteo' ? 0 : 1, 100_000)
      const nota = texto(d.nota ?? '', 'la nota', 0, 200)
      const id = entero(d.producto, 'el producto', 1, Number.MAX_SAFE_INTEGER)
      return junto(() => {
        const f = productoPorId(id)
        if (f.sale_de !== null) throw new Fallo(400, `«${f.nombre}» sale de «${f.base_nombre}»: apunta ahí las existencias.`)
        if (f.existencias === null && tipo === 'salida') throw new Fallo(409, `Primero cuenta cuántas unidades hay de «${f.nombre}».`)
        mover(id, { entrada: cantidad, salida: -cantidad, conteo: cantidad - (f.existencias ?? 0) }[tipo], tipo, quien.id, nota)
        return comoProducto(productoPorId(id))
      })
    }],

    ['GET', /^\/api\/usuarios$/, 'usuarios', () => todos<FilaUsuario>('SELECT * FROM usuarios ORDER BY activo DESC, id').map(comoUsuario)],

    ['POST', /^\/api\/usuarios$/, 'usuarios', async ({ cuerpo }) => {
      const d = await cuerpo()
      const [nombre, usuario, rol, cifrada] = [texto(d.nombre, 'el nombre', 1, 60), nombreDeUsuario(d.usuario), uno(d.rol, 'el rol', ROLES), await cifrar(clave(d.clave))]
      return usuarioPorId(nuevoUsuario(nombre, usuario, cifrada, rol, d.factura === true))
    }],

    ['PATCH', /^\/api\/usuarios\/(\d+)$/, 'usuarios', async ({ req, id, quien, cuerpo }) => {
      if (!fila('SELECT id FROM usuarios WHERE id = ?', id)) throw new Fallo(404, 'Esa persona ya no está en la lista.')
      const d = await cuerpo()
      const cifrada = 'clave' in d ? await cifrar(clave(d.clave)) : null
      return junto(() => {
        const antes = usuarioPorId(id)
        const nuevo = {
          nombre: 'nombre' in d ? texto(d.nombre, 'el nombre', 1, 60) : antes.nombre,
          rol: 'rol' in d ? uno(d.rol, 'el rol', ROLES) : antes.rol,
          factura: 'factura' in d ? d.factura === true : antes.factura,
          activo: 'activo' in d ? d.activo === true : antes.activo,
        }
        if (id === quien.id && (nuevo.rol !== antes.rol || !nuevo.activo)) throw new Fallo(400, 'No puedes quitarte a ti el acceso de administrador. Pídeselo a otra persona administradora.')
        hacer('UPDATE usuarios SET nombre = ?, rol = ?, factura = ?, activo = ? WHERE id = ?', nuevo.nombre, nuevo.rol, nuevo.factura ? 1 : 0, nuevo.activo ? 1 : 0, id)
        if (cifrada) hacer('UPDATE usuarios SET clave = ? WHERE id = ?', cifrada, id)
        // Con otra contraseña o sin acceso, lo que tuviera abierto deja de valer.
        if (cifrada || !nuevo.activo) cerrarSesiones(id, id === quien.id ? huella(testigoDe(req)!) : '')
        return usuarioPorId(id)
      })
    }],

    ['GET', /^\/api\/ajustes$/, ['ajustes', 'facturar'], leerAjustes],

    ['PATCH', /^\/api\/ajustes$/, 'ajustes', async ({ cuerpo }) => {
      const d = await cuerpo()
      if (typeof d.impuesto !== 'number' || !(d.impuesto >= 0 && d.impuesto <= 50)) throw new Fallo(400, 'El impuesto tiene que estar entre 0 y 50 %.')
      const nuevos: Ajustes = { negocio: texto(d.negocio, 'el nombre del negocio', 1, 80), documento: texto(d.documento ?? '', 'el identificador fiscal', 0, 40), direccion: texto(d.direccion ?? '', 'la dirección', 0, 160), impuesto: d.impuesto }
      junto(() => Object.entries(nuevos).forEach(([campo, valor]) => hacer('INSERT INTO ajustes (clave, valor) VALUES (?, ?) ON CONFLICT (clave) DO UPDATE SET valor = excluded.valor', campo, String(valor))))
      return nuevos
    }],

    ['GET', /^\/api\/facturas$/, 'facturar', ({ url }): FacturaBreve[] => {
      const buscar = (url.searchParams.get('buscar') ?? '').trim().slice(0, 60)
      const numero = /^\d+$/.test(buscar) ? Number(buscar) : -1
      const parecido = `%${buscar.replace(/[\\%_]/g, '\\$&')}%`
      return todos<FilaFactura>(`${FACTURAS} WHERE f.fecha >= ? AND f.fecha < ? AND (? = '' OR f.numero = ? OR f.cliente LIKE ? ESCAPE '\\' OR f.documento LIKE ? ESCAPE '\\') ORDER BY f.numero DESC LIMIT 300`,
        fechaDe(url.searchParams.get('desde'), '0'), fechaDe(url.searchParams.get('hasta'), '9'), buscar, numero, parecido, parecido).map(breve)
    }],

    ['GET', /^\/api\/facturas\/(\d+)$/, 'facturar', ({ id }) => facturaPorId(id)],

    ['POST', /^\/api\/facturas$/, 'facturar', async ({ quien, cuerpo }) => {
      const d = await cuerpo()
      const envio = texto(d.envio, 'el envío', 8, 60)
      const repetida = fila<{ id: number }>('SELECT id FROM facturas WHERE envio = ?', envio)
      if (repetida) return facturaPorId(repetida.id)
      if (!Array.isArray(d.lineas) || !d.lineas.length || d.lineas.length > 100) throw new Fallo(400, 'Añade al menos un producto a la factura.')
      const pedidas = new Map<number, number>()
      for (const linea of d.lineas as Record<string, unknown>[]) {
        const producto = entero(linea?.producto, 'los productos', 1, Number.MAX_SAFE_INTEGER)
        pedidas.set(producto, (pedidas.get(producto) ?? 0) + entero(linea?.cantidad, 'la cantidad', 1, 10_000))
      }
      const cliente = texto(d.cliente ?? '', 'el nombre del cliente', 0, 80) || 'Cliente de mostrador'
      const documento = texto(d.documento ?? '', 'el documento del cliente', 0, 40)
      const pago = uno(d.pago, 'la forma de pago', Object.keys(PAGOS))
      const { impuesto } = leerAjustes()

      return junto(() => {
        const lineas = [...pedidas].map(([id, cantidad]) => {
          const f = productoPorId(id)
          if (!f.activo) throw new Fallo(409, `«${f.nombre}» está retirado y no se puede facturar.`)
          return { f, cantidad, precio: f.precio }
        })
        const { total } = cuentas(lineas, impuesto)
        // El precio lo pone siempre el servidor. Si no es el que se veía en pantalla, se avisa antes de cobrar.
        if (d.total !== total) throw new Fallo(409, `Algún precio ha cambiado: ahora el total es ${dinero(total)}. Revísalo y vuelve a emitir.`)
        const numero = fila<{ n: number }>('SELECT COALESCE(MAX(numero), 0) + 1 AS n FROM facturas')!.n
        const id = Number(hacer('INSERT INTO facturas (numero, envio, fecha, usuario_id, cliente, documento, pago, impuesto, total) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', numero, envio, ahora(), quien.id, cliente, documento, pago, impuesto, total).lastInsertRowid)
        for (const { f, cantidad, precio } of lineas) {
          hacer('INSERT INTO lineas (factura_id, producto_id, nombre, cantidad, precio) VALUES (?, ?, ?, ?, ?)', id, f.id, f.nombre, cantidad, precio)
          // Lo que no se ha contado nunca no se descuenta.
          const contado = f.sale_de === null ? f.existencias : f.base_existencias
          if (contado !== null) mover(f.sale_de ?? f.id, -cantidad * (f.sale_unidades ?? 1), 'venta', quien.id, `Factura ${numero}`, id)
        }
        return facturaPorId(id)
      })
    }],

    ['POST', /^\/api\/facturas\/(\d+)\/anular$/, 'anular', async ({ id, quien, cuerpo }) => {
      const d = await cuerpo()
      const motivo = texto(d.motivo, 'el motivo', 3, 200)
      return junto(() => {
        const factura = facturaPorId(id)
        if (factura.anulada) throw new Fallo(409, 'Esta factura ya estaba anulada.')
        hacer('UPDATE facturas SET anulada = ?, anulada_por = ?, motivo = ? WHERE id = ?', ahora(), quien.id, motivo, id)
        if (d.devolver === true)
          for (const m of todos<{ producto_id: number; cambio: number }>("SELECT producto_id, cambio FROM movimientos WHERE factura_id = ? AND tipo = 'venta'", id)) mover(m.producto_id, -m.cambio, 'anulacion', quien.id, `Factura ${factura.numero} anulada`, id)
        return facturaPorId(id)
      })
    }],

    ['GET', /^\/api\/facturado$/, 'facturar', ({ url }): Resumen => {
      const entre = [fechaDe(url.searchParams.get('desde'), '0'), fechaDe(url.searchParams.get('hasta'), '9')] as const
      const vendidos = new Map(todos<{ id: number; unidades: number; importe: number }>('SELECT l.producto_id AS id, SUM(l.cantidad) AS unidades, SUM(l.cantidad * l.precio) AS importe FROM lineas l JOIN facturas f ON f.id = l.factura_id WHERE f.anulada IS NULL AND f.fecha >= ? AND f.fecha < ? GROUP BY l.producto_id', ...entre).map((v) => [v.id, v]))
      const productos = todos<FilaProducto>(`${PRODUCTOS} ORDER BY p.id`)
        .map((f) => ({ ...comoProducto(f), unidades: vendidos.get(f.id)?.unidades ?? 0, importe: vendidos.get(f.id)?.importe ?? 0 }))
        .filter((p) => p.activo || p.unidades > 0)
        .map(({ id, nombre, categoria, foto, clave: suya, precio, existencias, minimo, activo, unidades, importe }) => ({ id, nombre, categoria, foto, clave: suya, precio, existencias, minimo, activo, unidades, importe }))
      return {
        productos,
        facturas: fila<{ n: number }>('SELECT COUNT(*) AS n FROM facturas WHERE anulada IS NULL AND fecha >= ? AND fecha < ?', ...entre)!.n,
        unidades: productos.reduce((suma, p) => suma + p.unidades, 0),
        importe: productos.reduce((suma, p) => suma + p.importe, 0),
      }
    }],
  ]

  const responder = (res: ServerResponse, estado: number, valor?: unknown) => {
    res.statusCode = estado
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.end(JSON.stringify(valor ?? {}))
  }

  /** Atiende /api y /fotos. Devuelve false si la petición no es suya. */
  return async function atender(req: IncomingMessage, res: ServerResponse): Promise<boolean> {
    const url = new URL(req.url ?? '/', 'http://local')

    const foto = /^\/fotos\/([a-f0-9]{32}\.(webp|jpg|png))$/.exec(url.pathname)
    if (foto && req.method === 'GET') {
      const archivo = datos.fotos && join(datos.fotos, foto[1])
      if (!archivo || !existsSync(archivo)) return responder(res, 404, { error: 'Esa foto ya no está.' }), true
      res.setHeader('Content-Type', TIPOS_FOTO[foto[2]])
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
      res.setHeader('X-Content-Type-Options', 'nosniff')
      createReadStream(archivo).pipe(res)
      return true
    }
    if (!url.pathname.startsWith('/api/')) return false

    try {
      // Otra web no puede poner esta cabecera, así que no puede hacer nada en nombre de quien tiene la sesión abierta.
      if (req.method !== 'GET' && req.headers['x-shopeat'] !== '1') throw new Fallo(403, 'Petición no permitida.')
      const candidata = rutas.flatMap(([metodo, camino, quien, accion]) => {
        const encaja = metodo === req.method && camino.exec(url.pathname)
        return encaja ? [{ quien, accion, id: Number(encaja[1]) }] : []
      })[0]
      if (!candidata) throw new Fallo(404, 'No existe.')
      const usuario = candidata.quien === 'todos' ? null : quienEs(req)
      if (candidata.quien !== 'todos') {
        if (!usuario) throw new Fallo(401, 'Tu sesión ha terminado. Vuelve a entrar.')
        const vale = candidata.quien === 'equipo' || [candidata.quien].flat().some((permiso) => puede(usuario, permiso))
        if (!vale) throw new Fallo(403, 'Tu rol no permite hacer esto.')
      }
      const cuerpo = async () => {
        const crudo = (await leer(req, 64 * 1024)).toString('utf8')
        try {
          const valor = JSON.parse(crudo || '{}')
          if (valor && typeof valor === 'object' && !Array.isArray(valor)) return valor as Record<string, unknown>
        } catch {}
        throw new Fallo(400, 'No se han entendido los datos.')
      }
      responder(res, 200, await candidata.accion({ req, res, url, id: candidata.id, quien: usuario!, cuerpo }))
    } catch (error) {
      if (error instanceof Fallo) responder(res, error.estado, { error: error.message })
      else {
        console.error(error)
        responder(res, 500, { error: 'Algo ha fallado en el servidor. Vuelve a intentarlo.' })
      }
    }
    return true
  }
}
