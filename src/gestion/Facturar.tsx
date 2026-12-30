import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { cuentas, dinero } from '../../shared/factura'
import { puede } from '../../shared/permisos'
import { CATEGORIAS, PAGOS, type Ajustes, type Categoria, type Factura, type FacturaBreve, type Pago, type Producto, type Resumen, type Usuario } from '../../shared/tipos'
import { api, useDatos } from './api'
import { Buscador, Cabecera, Campo, Casilla, cuando, cuandoEntero, cuantos, encaja, Existencias, Fallo, Formulario, Miniatura, Ventana } from './piezas'

// --- La factura, en pantalla y en papel -------------------------------------

function Papel({ factura, ajustes }: { factura: Factura; ajustes: Ajustes }) {
  const { base, cuota } = cuentas(factura.lineas, factura.impuesto)
  return (
    <article className="text-[15px]">
      <div className="flex flex-wrap justify-between gap-4">
        <div>
          <p className="ancha text-2xl font-extrabold">{ajustes.negocio}</p>
          {ajustes.documento && <p>{ajustes.documento}</p>}
          {ajustes.direccion && <p>{ajustes.direccion}</p>}
        </div>
        <div className="sm:text-right">
          <p className="text-xl font-extrabold">Factura {factura.numero}</p>
          <p>{cuandoEntero(factura.fecha)}</p>
        </div>
      </div>
      <p className="mt-4">
        Cliente: <strong>{factura.cliente}</strong>
        {factura.documento && ` (${factura.documento})`}
      </p>
      {factura.anulada && <p className="mt-3 rounded-xl border-2 border-alerta px-4 py-2 font-bold text-alerta">Anulada: {factura.motivo}</p>}
      <table className="mt-4 w-full tabular-nums">
        <thead>
          <tr className="border-b-2 border-linea text-left">
            <th className="py-2 font-bold">Producto</th>
            <th className="py-2 text-right font-bold">Cantidad</th>
            <th className="py-2 pl-3 text-right font-bold max-sm:hidden">Precio</th>
            <th className="py-2 pl-3 text-right font-bold">Importe</th>
          </tr>
        </thead>
        <tbody>
          {factura.lineas.map((linea) => (
            <tr key={linea.producto} className="border-b border-linea">
              <td className="py-2">{linea.nombre}</td>
              <td className="py-2 text-right">{linea.cantidad}</td>
              <td className="py-2 pl-3 text-right max-sm:hidden">{dinero(linea.precio)}</td>
              <td className="py-2 pl-3 text-right">{dinero(linea.cantidad * linea.precio)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <dl className="mt-4 ml-auto grid w-fit grid-cols-[auto_auto] gap-x-8 gap-y-1 text-right tabular-nums">
        {factura.impuesto > 0 && (
          <>
            <dt>Base</dt>
            <dd>{dinero(base)}</dd>
            <dt>Impuesto ({String(factura.impuesto).replace('.', ',')} %)</dt>
            <dd>{dinero(cuota)}</dd>
          </>
        )}
        <dt className="text-xl font-extrabold">Total</dt>
        <dd className="text-xl font-extrabold">{dinero(factura.total)}</dd>
        <dt>Pago</dt>
        <dd>{PAGOS[factura.pago]}</dd>
      </dl>
    </article>
  )
}

function VerFactura({ id, usuario, cerrar, cambiada, nueva }: { id: number; usuario: Usuario; cerrar: () => void; cambiada?: () => void; nueva?: boolean }) {
  const { datos: factura, error, recargar } = useDatos<Factura>(`facturas/${id}`)
  const { datos: ajustes } = useDatos<Ajustes>('ajustes')
  const [anulando, setAnulando] = useState(false)
  if (!factura || !ajustes) return error ? <Fallo>{error}</Fallo> : null
  return (
    <Ventana titulo={nueva ? `Factura ${factura.numero} emitida` : `Factura ${factura.numero}`} cerrar={cerrar}>
      <Papel factura={factura} ajustes={ajustes} />
      {createPortal(<div className="hoja"><Papel factura={factura} ajustes={ajustes} /></div>, document.body)}
      <div className="mt-6 border-t-2 border-linea pt-5">
        {anulando ? (
          <Formulario
            boton="Anular factura"
            enviar={async (d) => {
              await api('POST', `facturas/${id}/anular`, { motivo: d.get('motivo'), devolver: d.get('devolver') === 'on' })
              setAnulando(false)
              recargar()
              cambiada?.()
            }}
            extra={
              <button type="button" className="btn" onClick={() => setAnulando(false)}>
                No anular
              </button>
            }
          >
            <p>La factura conserva su número y deja de sumar en lo facturado. No se puede deshacer.</p>
            <Campo titulo="Motivo">
              <input name="motivo" className="entrada" maxLength={200} autoFocus />
            </Campo>
            <Casilla nombre="devolver" titulo="Devolver los productos al inventario" ayuda="Desmárcalo si ya no se pueden vender." marcada />
          </Formulario>
        ) : (
          <div className="flex flex-wrap gap-3">
            <button type="button" className="btn btn-fuerte" onClick={() => print()}>
              Imprimir
            </button>
            {nueva && (
              <button type="button" className="btn" onClick={cerrar}>
                Hacer otra factura
              </button>
            )}
            {puede(usuario, 'anular') && !factura.anulada && !nueva && (
              <button type="button" className="btn btn-peligro" onClick={() => setAnulando(true)}>
                Anular
              </button>
            )}
          </div>
        )}
      </div>
    </Ventana>
  )
}

// --- Nueva factura ------------------------------------------------------------

const nuevoEnvio = () => crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`
/** El borrador sobrevive a cambiar de sección: se puede ir a mirar algo y volver. */
let borrador: { lineas: [number, number][]; envio: string } = { lineas: [], envio: nuevoEnvio() }

export function NuevaFactura({ usuario }: { usuario: Usuario }) {
  const { datos, error, recargar } = useDatos<Producto[]>('productos')
  const [lineas, setLineas] = useState(() => new Map(borrador.lineas))
  const [buscado, setBuscado] = useState('')
  const [emitida, setEmitida] = useState<number | null>(null)
  const [vuelta, setVuelta] = useState(0)
  useEffect(() => void (borrador.lineas = [...lineas]), [lineas])

  const venta = datos?.filter((p) => p.activo) ?? []
  const poner = (id: number, cantidad: number) =>
    setLineas((antes) => {
      const nuevas = new Map(antes)
      if (cantidad > 0) nuevas.set(id, Math.min(cantidad, 10_000))
      else nuevas.delete(id)
      return nuevas
    })
  const elegidas = venta.filter((p) => lineas.has(p.id)).map((p) => ({ producto: p, cantidad: lineas.get(p.id)!, precio: p.precio }))
  const { total } = cuentas(elegidas, 0)

  return (
    <div className="flex flex-col gap-7">
      <Cabecera titulo="Nueva factura" explica="Toca los productos que se lleva el cliente." />
      <Fallo>{error}</Fallo>
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_25rem]">
        <div className="flex flex-col gap-5">
          <div className="sm:max-w-sm">
            <Buscador valor={buscado} cambiar={setBuscado} texto="Buscar un producto" />
          </div>
          {(Object.keys(CATEGORIAS) as Categoria[]).map((categoria) => {
            const suyos = venta.filter((p) => p.categoria === categoria && encaja(p.nombre, buscado))
            return suyos.length ? (
              <section key={categoria} aria-label={CATEGORIAS[categoria]}>
                <h2 className="mb-2.5 text-lg font-extrabold">{CATEGORIAS[categoria]}</h2>
                <ul className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
                  {suyos.map((p) => {
                    const cantidad = lineas.get(p.id) ?? 0
                    const lleno = p.existencias !== null && cantidad >= p.existencias
                    return (
                      <li key={p.id}>
                        <button
                          type="button"
                          disabled={lleno}
                          onClick={() => poner(p.id, cantidad + 1)}
                          aria-label={`Añadir ${p.nombre}, ${dinero(p.precio)}`}
                          className={`flex w-full cursor-pointer items-center gap-3 rounded-2xl border-2 p-2.5 text-left disabled:cursor-default ${cantidad ? 'border-accion bg-suave' : 'border-linea hover:border-tenue'} ${p.existencias === 0 ? 'opacity-55' : ''}`}
                        >
                          <Miniatura producto={p} className="size-14" />
                          <span className="min-w-0 flex-1">
                            <span className="block leading-tight font-extrabold">{p.nombre}</span>
                            <span className="block text-[15px] tabular-nums">{dinero(p.precio)}</span>
                            <span className="block text-sm">
                              <Existencias quedan={p.existencias} minimo={0} />
                            </span>
                          </span>
                          {cantidad > 0 && <span className="grid size-9 place-items-center rounded-full bg-accion font-extrabold text-accion-tinta tabular-nums">{cantidad}</span>}
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </section>
            ) : null
          })}
          {datos && buscado && !venta.some((p) => encaja(p.nombre, buscado)) && <p className="text-lg">Nada se llama «{buscado}».</p>}
        </div>

        <div id="cuenta" className="scroll-mt-4 rounded-3xl bg-suave p-5 sm:p-6 lg:sticky lg:top-6">
          <Formulario
            key={vuelta}
            boton={elegidas.length ? `Emitir factura de ${dinero(total)}` : 'Emitir factura'}
            enviar={async (d) => {
              if (!elegidas.length) throw new Error('Añade al menos un producto a la factura.')
              try {
                const hecha = await api<Factura>('POST', 'facturas', { envio: borrador.envio, total, lineas: elegidas.map(({ producto, cantidad }) => ({ producto: producto.id, cantidad })), cliente: d.get('cliente'), documento: d.get('documento'), pago: d.get('pago') })
                borrador = { lineas: [], envio: nuevoEnvio() }
                setLineas(new Map())
                setEmitida(hecha.id)
                setVuelta((n) => n + 1)
              } finally {
                recargar()
              }
            }}
            extra={
              elegidas.length > 0 && (
                <button type="button" className="btn" onClick={() => setLineas(new Map())}>
                  Vaciar
                </button>
              )
            }
          >
            {elegidas.length ? (
              <ul className="flex flex-col gap-3">
                {elegidas.map(({ producto: p, cantidad }) => (
                  <li key={p.id} className="flex items-center gap-2.5">
                    <span className="min-w-0 flex-1 leading-tight">
                      <span className="block font-bold">{p.nombre}</span>
                      <span className="text-[15px] tabular-nums">{dinero(p.precio * cantidad)}</span>
                    </span>
                    <button type="button" className="btn size-11 min-h-0 p-0 text-xl" onClick={() => poner(p.id, cantidad - 1)} aria-label={`Quitar uno de ${p.nombre}`}>
                      −
                    </button>
                    <input
                      className="entrada h-11 min-h-0 w-14 px-1 text-center font-bold tabular-nums"
                      inputMode="numeric"
                      value={cantidad}
                      aria-label={`Cantidad de ${p.nombre}`}
                      onChange={(e) => /^\d{1,5}$/.test(e.target.value) && Number(e.target.value) > 0 && poner(p.id, Number(e.target.value))}
                    />
                    <button type="button" className="btn size-11 min-h-0 p-0 text-xl" onClick={() => poner(p.id, cantidad + 1)} aria-label={`Añadir uno de ${p.nombre}`}>
                      +
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-lg">Aún no hay productos.</p>
            )}
            <p className="flex items-baseline justify-between border-t-2 border-linea pt-4 text-3xl font-extrabold">
              <span>Total</span>
              <span className="tabular-nums" aria-live="polite">
                {dinero(total)}
              </span>
            </p>
            <fieldset>
              <legend className="mb-1.5 font-bold">Cómo paga</legend>
              <div className="flex flex-wrap gap-2">
                {(Object.keys(PAGOS) as Pago[]).map((pago, i) => (
                  <label key={pago} className="eleccion items-center gap-2 bg-white px-3 py-2.5 font-semibold">
                    <input type="radio" name="pago" value={pago} defaultChecked={i === 0} className="!mt-0" />
                    {PAGOS[pago]}
                  </label>
                ))}
              </div>
            </fieldset>
            <Campo titulo="Cliente (opcional)" ayuda="Vacío: «Cliente de mostrador».">
              <input name="cliente" className="entrada" maxLength={80} autoComplete="off" />
            </Campo>
            <Campo titulo="Documento del cliente (opcional)">
              <input name="documento" className="entrada" maxLength={40} autoComplete="off" />
            </Campo>
          </Formulario>
        </div>
      </div>
      {elegidas.length > 0 && (
        <button type="button" className="btn btn-fuerte sticky bottom-4 justify-between shadow-xl lg:hidden" onClick={() => document.getElementById('cuenta')!.scrollIntoView({ behavior: 'smooth' })}>
          <span>Ver la factura ({cuantos(elegidas.reduce((n, { cantidad }) => n + cantidad, 0), 'producto', 'productos')})</span>
          <span className="tabular-nums">{dinero(total)}</span>
        </button>
      )}
      {emitida !== null && <VerFactura id={emitida} usuario={usuario} cerrar={() => setEmitida(null)} nueva />}
    </div>
  )
}

// --- Fechas -------------------------------------------------------------------

type Rango = { desde: string; hasta: string }
const diaDe = (fecha: Date) => `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`
const RANGOS = { hoy: 'Hoy', semana: 'Últimos 7 días', mes: 'Este mes', todo: 'Desde el principio', otro: 'Entre dos fechas' } as const

function rangoDe(cual: keyof typeof RANGOS): Rango {
  const hoy = new Date()
  const desde = { hoy: hoy, semana: new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - 6), mes: new Date(hoy.getFullYear(), hoy.getMonth(), 1), otro: hoy, todo: null }[cual]
  return { desde: desde ? diaDe(desde) : '', hasta: cual === 'todo' ? '' : diaDe(hoy) }
}
/** Días del calendario local a instantes; `hasta` incluye el día entero. */
const consulta = ({ desde, hasta }: Rango, buscar = '') => {
  const partes = new URLSearchParams()
  if (desde) partes.set('desde', new Date(`${desde}T00:00`).toISOString())
  if (hasta) {
    const fin = new Date(`${hasta}T00:00`)
    fin.setDate(fin.getDate() + 1)
    partes.set('hasta', fin.toISOString())
  }
  if (buscar.trim()) partes.set('buscar', buscar.trim())
  return partes.toString()
}

function Fechas({ rango, cambiar, inicial }: { rango: Rango; cambiar: (rango: Rango) => void; inicial: keyof typeof RANGOS }) {
  const [cual, setCual] = useState<keyof typeof RANGOS>(inicial)
  return (
    <>
      <select
        className="entrada w-auto"
        aria-label="Fechas"
        value={cual}
        onChange={(e) => {
          const nuevo = e.target.value as keyof typeof RANGOS
          setCual(nuevo)
          cambiar(rangoDe(nuevo))
        }}
      >
        {Object.entries(RANGOS).map(([id, nombre]) => (
          <option key={id} value={id}>
            {nombre}
          </option>
        ))}
      </select>
      {cual === 'otro' && (
        <span className="flex flex-wrap items-center gap-2">
          <input type="date" className="entrada w-auto" aria-label="Desde" value={rango.desde} max={rango.hasta} onChange={(e) => e.target.value && cambiar({ ...rango, desde: e.target.value })} />
          a
          <input type="date" className="entrada w-auto" aria-label="Hasta" value={rango.hasta} min={rango.desde} onChange={(e) => e.target.value && cambiar({ ...rango, hasta: e.target.value })} />
        </span>
      )}
    </>
  )
}

// --- Facturas emitidas ----------------------------------------------------------

export function Facturas({ usuario }: { usuario: Usuario }) {
  const [rango, setRango] = useState(() => rangoDe('todo'))
  const [buscado, setBuscado] = useState('')
  const [filtro, setFiltro] = useState('')
  useEffect(() => {
    const espera = setTimeout(() => setFiltro(buscado), 250)
    return () => clearTimeout(espera)
  }, [buscado])
  const { datos, error, recargar } = useDatos<FacturaBreve[]>(`facturas?${consulta(rango, filtro)}`)
  const [abierta, setAbierta] = useState<number | null>(null)
  return (
    <div className="flex flex-col gap-7">
      <Cabecera titulo="Facturas" explica="Todas las emitidas. Ábrelas para verlas, imprimirlas o anularlas." />
      <Fallo>{error}</Fallo>
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-60 flex-1 sm:max-w-sm">
          <Buscador valor={buscado} cambiar={setBuscado} texto="Número, cliente o documento" />
        </div>
        <Fechas rango={rango} cambiar={setRango} inicial="todo" />
      </div>
      {datos?.length === 0 && <p className="text-lg">{filtro || rango.desde ? 'No hay facturas con esos datos.' : 'Todavía no hay facturas.'}</p>}
      <ul className="divide-y-2 divide-linea border-y-2 border-linea empty:hidden">
        {datos?.map((f) => (
          <li key={f.id}>
            <button type="button" onClick={() => setAbierta(f.id)} className="grid w-full cursor-pointer grid-cols-[1fr_auto] items-center gap-x-6 gap-y-1 px-1 py-3.5 text-left hover:bg-suave sm:grid-cols-[8rem_1fr_auto_8rem]">
              <span className="text-lg font-extrabold">Factura {f.numero}</span>
              <span className={`max-sm:order-3 max-sm:col-span-2 ${f.anulada ? 'text-tenue' : ''}`}>
                {f.cliente}, {cuantos(f.unidades, 'producto', 'productos')}
                {f.anulada && <strong className="text-alerta"> (anulada)</strong>}
              </span>
              <span className="text-[15px] text-tenue max-sm:order-4 max-sm:col-span-2">
                {cuando(f.fecha)}, {f.quien}
              </span>
              <span className={`text-right text-xl font-extrabold tabular-nums ${f.anulada ? 'text-tenue line-through' : ''}`}>{dinero(f.total)}</span>
            </button>
          </li>
        ))}
      </ul>
      {datos?.length === 300 && <p className="text-tenue">Se ven las 300 más recientes. Acota las fechas para encontrar otras.</p>}
      {abierta !== null && <VerFactura id={abierta} usuario={usuario} cerrar={() => setAbierta(null)} cambiada={recargar} />}
    </div>
  )
}

// --- Lo facturado, producto a producto -----------------------------------------

export function Facturado() {
  const [rango, setRango] = useState(() => rangoDe('mes'))
  const [buscado, setBuscado] = useState('')
  const { datos, error } = useDatos<Resumen>(`facturado?${consulta(rango)}`)
  const lista = datos?.productos.filter((p) => encaja(p.nombre, buscado)).sort((a, b) => b.importe - a.importe || a.id - b.id) ?? []
  const suma = (campo: 'unidades' | 'importe') => lista.reduce((total, p) => total + p[campo], 0)
  return (
    <div className="flex flex-col gap-7">
      <Cabecera titulo="Productos facturados" explica="Cuánto se ha facturado de cada producto y cuánto queda. Las facturas anuladas no suman." />
      <Fallo>{error}</Fallo>
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-60 flex-1 sm:max-w-sm">
          <Buscador valor={buscado} cambiar={setBuscado} texto="¿Tenemos…? Busca un producto" />
        </div>
        <Fechas rango={rango} cambiar={setRango} inicial="mes" />
      </div>
      {datos && (
        <p className="text-xl">
          {datos.facturas ? (
            <>
              <strong className="text-3xl font-extrabold tabular-nums">{dinero(datos.importe)}</strong> en {cuantos(datos.facturas, 'factura', 'facturas')} y {cuantos(datos.unidades, 'producto', 'productos')}.
            </>
          ) : (
            'En estas fechas no se ha facturado nada.'
          )}
        </p>
      )}
      {datos && !lista.length && <p className="text-lg">Nada se llama «{buscado}».</p>}
      {lista.length > 0 && (
        <table className="w-full tabular-nums">
          <thead>
            <tr className="border-b-2 border-linea text-left">
              <th className="py-3 font-bold">Producto</th>
              <th className="py-3 font-bold max-sm:hidden">Precio</th>
              <th className="py-3 font-bold max-sm:hidden">Queda en inventario</th>
              <th className="py-3 pl-3 text-right font-bold">Facturado</th>
              <th className="py-3 pl-3 text-right font-bold">Importe</th>
            </tr>
          </thead>
          <tbody>
            {lista.map((p) => (
              <tr key={p.id} className="border-b border-linea">
                <td className="py-3">
                  <span className="flex items-center gap-3">
                    <Miniatura producto={p} className="size-12 max-sm:hidden" />
                    <span>
                      <span className="block text-lg leading-tight font-extrabold">{p.nombre}</span>
                      <span className="block text-[15px] sm:hidden">
                        {dinero(p.precio)}. <Existencias quedan={p.existencias} minimo={p.minimo} />
                      </span>
                      {!p.activo && <span className="text-[15px] text-tenue">Ya no se vende</span>}
                    </span>
                  </span>
                </td>
                <td className="py-3 max-sm:hidden">{dinero(p.precio)}</td>
                <td className="py-3 max-sm:hidden">
                  <Existencias quedan={p.existencias} minimo={p.minimo} />
                </td>
                <td className="py-3 pl-3 text-right text-lg">{p.unidades}</td>
                <td className="py-3 pl-3 text-right text-lg font-extrabold">{dinero(p.importe)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="text-lg font-extrabold">
              <td className="py-4">Total</td>
              <td className="max-sm:hidden" colSpan={2} />
              <td className="py-4 pl-3 text-right">{suma('unidades')}</td>
              <td className="py-4 pl-3 text-right">{dinero(suma('importe'))}</td>
            </tr>
          </tfoot>
        </table>
      )}
    </div>
  )
}
