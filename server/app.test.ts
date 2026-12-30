import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { Rol } from '../shared/permisos'
import type { Factura, Producto, ProductoWeb, Resumen, Usuario } from '../shared/tipos'
import { crearApi } from './app'
import { cifrar } from './claves'
import { abrir, type Datos } from './datos'

const CLAVE = 'solo-para-pruebas'
let cifrada = ''
let servidor: Server
let datos: Datos
let base = ''
const galletas: Record<string, string> = {}

/** Llama a la API como lo haría el navegador de esa persona. */
async function pedir<T = any>(quien: string | null, metodo: string, camino: string, cuerpo?: unknown, cabeceras: Record<string, string> = {}) {
  const res = await fetch(base + camino, {
    method: metodo,
    headers: { 'x-shopeat': '1', ...(quien && galletas[quien] ? { cookie: galletas[quien] } : {}), ...cabeceras },
    body: cuerpo instanceof Uint8Array ? (cuerpo as BodyInit) : cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  })
  const nueva = res.headers.get('set-cookie')
  return { estado: res.status, datos: (await res.json()) as T, galleta: nueva }
}
const entrar = async (quien: string, clave = CLAVE) => {
  const r = await pedir(null, 'POST', '/api/entrar', { usuario: quien, clave })
  if (r.galleta) galletas[quien] = r.galleta.split(';')[0]
  return r
}
const persona = (usuario: string, rol: Rol, factura = false) =>
  datos.hacer('INSERT INTO usuarios (nombre, usuario, clave, rol, factura, creado) VALUES (?, ?, ?, ?, ?, ?)', usuario, usuario, cifrada, rol, factura ? 1 : 0, '')
const id = (clave: string) => datos.uno<{ id: number }>('SELECT id FROM productos WHERE clave = ?', clave)!.id
const quedan = (clave: string) => datos.uno<{ n: number | null }>('SELECT existencias AS n FROM productos WHERE clave = ?', clave)!.n
const contar = (clave: string, cantidad: number) => pedir('emp', 'POST', '/api/movimientos', { producto: id(clave), tipo: 'conteo', cantidad })
let envios = 0
const facturar = (lineas: { producto: number; cantidad: number }[], total: number, mas = {}, quien = 'admin') =>
  pedir<Factura>(quien, 'POST', '/api/facturas', { envio: `prueba-${++envios}`, lineas, total, pago: 'efectivo', ...mas })

beforeAll(async () => {
  cifrada = await cifrar(CLAVE)
})
const levantar = async (primerUsoWeb = false) => {
  datos = abrir(':memory:')
  const api = crearApi(datos, { primerUsoWeb })
  servidor = createServer(async (req, res) => void ((await api(req, res)) || res.writeHead(404).end('{}')))
  await new Promise<void>((listo) => servidor.listen(0, '127.0.0.1', listo))
  base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`
}
const bajar = () => {
  servidor?.closeAllConnections()
  servidor?.close()
  datos?.cerrar()
}

describe('con equipo', () => {
  beforeEach(async () => {
    bajar()
    await levantar()
    persona('admin', 'administrador')
    persona('mod', 'moderador')
    persona('emp', 'empleado')
    persona('caja', 'empleado', true)
    await Promise.all(['admin', 'mod', 'emp', 'caja'].map((quien) => entrar(quien)))
  })
  afterAll(bajar)

  it('cada rol llega solo a lo suyo', async () => {
    const p = id('fresa')
    const acciones: [string, string, unknown?][] = [
      ['POST', '/api/productos', { nombre: 'Bizcocho', categoria: 'pasteleria', precio: 350 }],
      ['PATCH', `/api/productos/${p}`, { precio: 500 }],
      ['PATCH', `/api/productos/${p}`, { descripcion: 'Otra' }],
      ['POST', '/api/movimientos', { producto: p, tipo: 'entrada', cantidad: 3 }],
      ['GET', '/api/movimientos'],
      ['GET', '/api/usuarios'],
      ['POST', '/api/usuarios', {}],
      ['PATCH', '/api/ajustes', {}],
      ['GET', '/api/facturas'],
      ['GET', '/api/facturado'],
      ['POST', '/api/facturas', {}],
      ['POST', '/api/facturas/1/anular', { motivo: 'xxx' }],
    ]
    const permitido = async (quien: string | null) => (await Promise.all(acciones.map(async ([m, c, d]) => (await pedir(quien, m, c, d)).estado))).map((e) => (e === 401 || e === 403 ? '-' : 'x')).join('')
    expect(await permitido('admin')).toBe('xxxxxxxxxxxx')
    expect(await permitido('mod')).toBe('--x---------')
    expect(await permitido('emp')).toBe('---xx-------')
    expect(await permitido('caja')).toBe('---xx---xxx-')
    expect(await permitido(null)).toBe('------------')
  })

  it('el moderador no cuela un precio junto a la descripción', async () => {
    const r = await pedir('mod', 'PATCH', `/api/productos/${id('fresa')}`, { descripcion: 'Rebajada', precio: 1 })
    expect(r.estado).toBe(403)
    const [fresa] = (await pedir<Producto[]>('mod', 'GET', '/api/productos')).datos.filter((x) => x.clave === 'fresa')
    expect([fresa.precio, fresa.descripcion.startsWith('Fresa triturada')]).toEqual([440, true])
  })

  it('nunca enseña contraseñas', async () => {
    const r = await pedir<Usuario[]>('admin', 'GET', '/api/usuarios')
    expect(JSON.stringify(r.datos)).not.toMatch(/clave|:[0-9a-f]{64}/)
  })

  it('lo que cambia el administrador llega a la web, y el agotado también', async () => {
    await pedir('admin', 'PATCH', `/api/productos/${id('fresa')}`, { precio: 525 })
    await contar('fresa', 0)
    await pedir('admin', 'POST', '/api/productos', { nombre: 'Bizcocho', categoria: 'pasteleria', precio: 350 })
    await pedir('admin', 'POST', '/api/productos', { nombre: 'Secreto', categoria: 'otro', precio: 1, visible: false })
    const { datos: web } = await pedir<ProductoWeb[]>(null, 'GET', '/api/catalogo')
    expect(web.find((x) => x.clave === 'fresa')).toMatchObject({ precio: 525, disponible: false })
    expect(web.find((x) => x.clave === 'matcha')).toMatchObject({ precio: 440, disponible: true })
    expect(web.map((x) => x.nombre)).toContain('Bizcocho')
    expect(web.map((x) => x.nombre)).not.toContain('Secreto')
    expect(web[0]).not.toHaveProperty('existencias')
  })

  it('el inventario no baja de cero ni resta de lo que no se ha contado', async () => {
    const p = id('cacao')
    expect((await pedir('emp', 'POST', '/api/movimientos', { producto: p, tipo: 'salida', cantidad: 1 })).estado).toBe(409)
    await contar('cacao', 10)
    await pedir('emp', 'POST', '/api/movimientos', { producto: p, tipo: 'entrada', cantidad: 5 })
    expect((await pedir('emp', 'POST', '/api/movimientos', { producto: p, tipo: 'salida', cantidad: 16 })).estado).toBe(409)
    await pedir('emp', 'POST', '/api/movimientos', { producto: p, tipo: 'salida', cantidad: 4 })
    expect(quedan('cacao')).toBe(11)
    expect((await pedir('emp', 'POST', '/api/movimientos', { producto: id('caja'), tipo: 'conteo', cantidad: 1 })).estado).toBe(400)
  })

  it('una factura numera, suma y descuenta; la caja gasta seis galletas', async () => {
    await contar('fresa', 10)
    await contar('galleta', 20)
    const r = await facturar([{ producto: id('fresa'), cantidad: 2 }, { producto: id('caja'), cantidad: 2 }], 5480, {}, 'caja')
    expect(r.datos).toMatchObject({ numero: 1, total: 5480, unidades: 4, cliente: 'Cliente de mostrador', quien: 'caja' })
    expect([quedan('fresa'), quedan('galleta')]).toEqual([8, 8])
    expect((await facturar([{ producto: id('fresa'), cantidad: 1 }], 440)).datos.numero).toBe(2)
    const { datos: resumen } = await pedir<Resumen>('admin', 'GET', '/api/facturado')
    expect(resumen).toMatchObject({ facturas: 2, unidades: 5, importe: 5920 })
    expect(resumen.productos.find((x) => x.clave === 'fresa')).toMatchObject({ unidades: 3, importe: 1320, existencias: 7 })
    expect(resumen.productos.find((x) => x.clave === 'caja')).toMatchObject({ unidades: 2, existencias: 1 })
  })

  it('sin existencias bastantes no se emite nada, ni a medias', async () => {
    await contar('fresa', 10)
    await contar('galleta', 5)
    const r = await facturar([{ producto: id('fresa'), cantidad: 1 }, { producto: id('caja'), cantidad: 1 }], 2740)
    expect([r.estado, quedan('fresa'), quedan('galleta')]).toEqual([409, 10, 5])
    expect((await pedir<unknown[]>('admin', 'GET', '/api/facturas')).datos).toHaveLength(0)
  })

  it('un doble clic no factura dos veces, y un precio viejo se avisa', async () => {
    const doble = { envio: 'el-mismo-envio' }
    const dos = await Promise.all([0, 1].map(() => facturar([{ producto: id('fresa'), cantidad: 1 }], 440, doble)))
    expect(dos.map((r) => r.datos.numero)).toEqual([1, 1])
    await pedir('admin', 'PATCH', `/api/productos/${id('fresa')}`, { precio: 500 })
    const r = await facturar([{ producto: id('fresa'), cantidad: 1 }], 440)
    expect([r.estado, (r.datos as any).error]).toEqual([409, expect.stringContaining('$5.00')])
    // La factura ya emitida conserva su precio.
    expect((await pedir<Factura>('admin', 'GET', '/api/facturas/1')).datos.lineas[0].precio).toBe(440)
  })

  it('anular conserva el número, deja de sumar y devuelve solo si se pide', async () => {
    await contar('fresa', 10)
    await facturar([{ producto: id('fresa'), cantidad: 3 }], 1320)
    await facturar([{ producto: id('fresa'), cantidad: 2 }], 880)
    expect((await pedir('admin', 'POST', '/api/facturas/1/anular', { motivo: 'Error', devolver: true })).datos).toMatchObject({ numero: 1, anulada: true })
    expect(quedan('fresa')).toBe(8)
    await pedir('admin', 'POST', '/api/facturas/2/anular', { motivo: 'Se cayó' })
    expect(quedan('fresa')).toBe(8)
    expect((await pedir('admin', 'POST', '/api/facturas/1/anular', { motivo: 'Otra vez', devolver: true })).estado).toBe(409)
    expect((await pedir<Resumen>('admin', 'GET', '/api/facturado')).datos.importe).toBe(0)
    expect((await facturar([{ producto: id('fresa'), cantidad: 1 }], 440)).datos.numero).toBe(3)
  })

  it('un producto retirado no se factura, pero sigue en el histórico', async () => {
    await facturar([{ producto: id('mango'), cantidad: 1 }], 440)
    await pedir('admin', 'PATCH', `/api/productos/${id('mango')}`, { activo: false })
    expect((await facturar([{ producto: id('mango'), cantidad: 1 }], 440)).estado).toBe(409)
    expect((await pedir<Resumen>('admin', 'GET', '/api/facturado')).datos.productos.find((x) => x.clave === 'mango')).toMatchObject({ unidades: 1, activo: false })
  })

  it('cambiar el rol vale al momento; quitar el acceso o la contraseña cierra la sesión', async () => {
    const emp = datos.uno<{ id: number }>("SELECT id FROM usuarios WHERE usuario = 'emp'")!.id
    await pedir('admin', 'PATCH', `/api/usuarios/${emp}`, { rol: 'moderador' })
    expect((await contar('fresa', 1)).estado).toBe(403)
    await pedir('admin', 'PATCH', `/api/usuarios/${emp}`, { clave: 'otra-clave-larga' })
    expect((await pedir('emp', 'GET', '/api/productos')).estado).toBe(401)
    expect((await entrar('emp', 'otra-clave-larga')).estado).toBe(200)
    await pedir('admin', 'PATCH', `/api/usuarios/${emp}`, { activo: false })
    expect((await entrar('emp', 'otra-clave-larga')).estado).toBe(401)
  })

  it('el administrador no puede dejarse fuera a sí mismo', async () => {
    const yo = datos.uno<{ id: number }>("SELECT id FROM usuarios WHERE usuario = 'admin'")!.id
    expect((await pedir('admin', 'PATCH', `/api/usuarios/${yo}`, { rol: 'empleado' })).estado).toBe(400)
    expect((await pedir('admin', 'PATCH', `/api/usuarios/${yo}`, { activo: false })).estado).toBe(400)
  })

  it('frena a quien prueba contraseñas, sin decir si el usuario existe', async () => {
    const malas = []
    for (let i = 0; i < 6; i++) malas.push(await pedir(null, 'POST', '/api/entrar', { usuario: 'mod', clave: `mala-${i}` }))
    expect(malas.map((r) => r.estado)).toEqual([401, 401, 401, 401, 401, 429])
    expect((await entrar('mod')).estado).toBe(429)
    expect((await pedir(null, 'POST', '/api/entrar', { usuario: 'nadie', clave: 'x' })).datos).toEqual(malas[0].datos)
  })

  it('la sesión va en una galleta que JavaScript no lee, y otra web no puede usarla', async () => {
    expect((await entrar('admin')).galleta).toMatch(/HttpOnly; SameSite=Strict/)
    expect((await pedir('admin', 'POST', '/api/productos', { nombre: 'x' }, { 'x-shopeat': '' })).estado).toBe(403)
    await pedir('admin', 'POST', '/api/salir')
    expect((await pedir('admin', 'GET', '/api/productos')).estado).toBe(401)
  })

  it('solo guarda fotos de verdad', async () => {
    const camino = `/api/productos/${id('fresa')}/foto`
    expect((await pedir('mod', 'PUT', camino, new TextEncoder().encode('<svg onload=alert(1)>'))).estado).toBe(400)
    const r = await pedir<Producto>('mod', 'PUT', camino, new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]))
    expect(r.datos.foto).toMatch(/^\/fotos\/[a-f0-9]{32}\.jpg$/)
    expect((await pedir('emp', 'PUT', camino, new Uint8Array([0xff, 0xd8, 0xff]))).estado).toBe(403)
  })
})

describe('primer uso', () => {
  const alta = { nombre: 'Dueña', usuario: 'duena', clave: 'una-clave-larga' }
  it('en desarrollo se crea una sola vez y solo desde este equipo', async () => {
    await levantar(true)
    expect((await pedir(null, 'POST', '/api/primer-uso', alta, { 'x-forwarded-for': '8.8.8.8' })).estado).toBe(403)
    expect((await pedir(null, 'GET', '/api/yo')).datos).toEqual({ usuario: null, primerUso: 'web' })
    const dos = await Promise.all([alta, { ...alta, usuario: 'intruso' }].map((d) => pedir(null, 'POST', '/api/primer-uso', d)))
    expect(dos.map((r) => r.estado).sort()).toEqual([200, 403])
    expect((await pedir(null, 'GET', '/api/yo')).datos.primerUso).toBe(null)
    bajar()
  })
  it('en producción no existe', async () => {
    await levantar()
    expect((await pedir(null, 'GET', '/api/yo')).datos.primerUso).toBe('consola')
    expect((await pedir(null, 'POST', '/api/primer-uso', alta)).estado).toBe(403)
    bajar()
  })
})
