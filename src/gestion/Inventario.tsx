import { useState } from 'react'
import type { Movimiento, Producto } from '../../shared/tipos'
import { api, useDatos } from './api'
import { Buscador, Cabecera, Campo, cuando, encaja, Existencias, Fallo, Formulario, Miniatura, Ventana } from './piezas'

type Tipo = 'entrada' | 'salida' | 'conteo'
const TIPOS: Record<Tipo, { boton: string; titulo: (nombre: string) => string; pregunta: string; ayuda: string; guardar: string }> = {
  entrada: { boton: 'Ha llegado', titulo: (n) => `Ha llegado más ${n}`, pregunta: '¿Cuántas unidades han llegado?', ayuda: 'Se suman a las que ya hay.', guardar: 'Sumar' },
  salida: { boton: 'Se ha perdido', titulo: (n) => `Se ha perdido ${n}`, pregunta: '¿Cuántas unidades faltan?', ayuda: 'Roturas, caducados o invitaciones. Lo que se factura ya se resta solo.', guardar: 'Restar' },
  conteo: { boton: 'Contar', titulo: (n) => `Contar ${n}`, pregunta: '¿Cuántas unidades hay ahora mismo?', ayuda: 'Esta cifra sustituye a la anterior.', guardar: 'Guardar conteo' },
}
const NOMBRES: Record<Movimiento['tipo'], string> = { entrada: 'Ha llegado', salida: 'Se ha perdido', conteo: 'Conteo', venta: 'Facturado', anulacion: 'Devuelto' }

function Apuntar({ producto, tipo, cerrar, hecho }: { producto: Producto; tipo: Tipo; cerrar: () => void; hecho: () => void }) {
  const [texto, setTexto] = useState('')
  const cantidad = /^\d+$/.test(texto) ? Number(texto) : null
  const hay = producto.existencias ?? 0
  const queda = cantidad === null ? null : { entrada: hay + cantidad, salida: hay - cantidad, conteo: cantidad }[tipo]
  const t = TIPOS[tipo]
  return (
    <Ventana titulo={t.titulo(producto.nombre)} cerrar={cerrar}>
      <Formulario
        boton={t.guardar}
        enviar={async (d) => {
          if (cantidad === null) throw new Error('Escribe la cantidad con números enteros.')
          await api('POST', 'movimientos', { producto: producto.id, tipo, cantidad, nota: d.get('nota') })
          hecho()
          cerrar()
        }}
      >
        <Campo titulo={t.pregunta} ayuda={t.ayuda}>
          <input className="entrada max-w-40 text-3xl font-extrabold tabular-nums" inputMode="numeric" value={texto} onChange={(e) => setTexto(e.target.value.trim())} autoFocus />
        </Campo>
        <p className="text-lg" aria-live="polite">
          {producto.existencias === null ? 'Hasta ahora no se había contado.' : `Ahora hay ${producto.existencias}.`} {queda !== null && queda >= 0 && <strong>Quedarán {queda}.</strong>}
          {queda !== null && queda < 0 && <strong className="text-alerta">No hay tantas.</strong>}
        </p>
        <Campo titulo="Nota (opcional)">
          <input name="nota" className="entrada" maxLength={200} />
        </Campo>
      </Formulario>
    </Ventana>
  )
}

export function Inventario() {
  const { datos, error, recargar } = useDatos<Producto[]>('productos')
  const historial = useDatos<Movimiento[]>('movimientos')
  const [buscado, setBuscado] = useState('')
  const [solo, setSolo] = useState(false)
  const [abierto, setAbierto] = useState<{ producto: Producto; tipo: Tipo } | null>(null)
  const vivos = datos?.filter((p) => p.activo) ?? []
  const falta = (p: Producto) => !p.sale && p.existencias !== null && p.existencias <= p.minimo
  const reponer = vivos.filter(falta)
  const lista = vivos.filter((p) => encaja(p.nombre, buscado) && (!solo || falta(p)))

  return (
    <div className="flex flex-col gap-7">
      <Cabecera titulo="Inventario" explica="Apunta lo que llega, lo que se pierde y lo que cuentas. Lo que se factura se resta solo." />
      <Fallo>{error}</Fallo>
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-60 flex-1 sm:max-w-sm">
          <Buscador valor={buscado} cambiar={setBuscado} texto="Buscar un producto" />
        </div>
        {(reponer.length > 0 || solo) && (
          <button type="button" className="btn" aria-pressed={solo} onClick={() => setSolo(!solo)}>
            {solo ? 'Ver todos' : `Ver qué reponer (${reponer.length})`}
          </button>
        )}
      </div>
      {datos && !lista.length && <p className="text-lg">{solo ? 'No hay nada que reponer.' : `Nada se llama «${buscado}».`}</p>}
      <ul className="divide-y-2 divide-linea border-y-2 border-linea empty:hidden">
        {lista.map((p) => (
          <li key={p.id} className="grid grid-cols-[auto_1fr_auto] items-center gap-x-4 gap-y-3 py-4 lg:grid-cols-[auto_1fr_7rem_auto] lg:gap-x-6">
            <Miniatura producto={p} />
            <div className="min-w-0">
              <p className="text-xl leading-tight font-extrabold">{p.nombre}</p>
              <p className="mt-1">
                <Existencias quedan={p.existencias} minimo={p.minimo} />
              </p>
            </div>
            <span className="text-right text-4xl font-extrabold tabular-nums">{p.existencias ?? '?'}</span>
            <div className="col-span-3 flex flex-wrap gap-2 lg:col-span-1 lg:w-[25rem] lg:justify-end">
              {p.sale ? (
                <p className="max-w-[34ch] text-[15px] text-tenue lg:text-right">
                  Cada una gasta {p.sale.unidades} de «{p.sale.nombre}». Cuéntalas ahí.
                </p>
              ) : (
                (Object.keys(TIPOS) as Tipo[])
                  .filter((tipo) => tipo !== 'salida' || p.existencias)
                  .map((tipo) => (
                    <button key={tipo} type="button" className="btn max-sm:flex-1 max-sm:px-3" onClick={() => setAbierto({ producto: p, tipo })} aria-label={`${TIPOS[tipo].boton}: ${p.nombre}`}>
                      {TIPOS[tipo].boton}
                    </button>
                  ))
              )}
            </div>
          </li>
        ))}
      </ul>

      <section aria-labelledby="ultimos" className="mt-4">
        <h2 id="ultimos" className="ancha text-2xl font-extrabold">
          Últimos movimientos
        </h2>
        {historial.datos?.length === 0 && <p className="mt-2 text-lg text-tenue">Todavía no hay ninguno. Empieza por contar un producto.</p>}
        <ul className="mt-3 divide-y divide-linea">
          {historial.datos?.map((m) => (
            <li key={m.id} className="grid grid-cols-[4.5rem_1fr] gap-x-4 py-2.5 sm:grid-cols-[4.5rem_1fr_auto]">
              <span className={`text-right text-lg font-extrabold tabular-nums ${m.cambio < 0 ? 'text-alerta' : ''}`}>{m.cambio > 0 ? `+${m.cambio}` : m.cambio === 0 ? '=' : `−${-m.cambio}`}</span>
              <span>
                <strong>{m.producto}</strong>, quedan {m.queda}. {NOMBRES[m.tipo]}
                {m.nota && `: ${m.nota}`}
              </span>
              <span className="text-[15px] text-tenue max-sm:col-start-2">
                {m.quien}, {cuando(m.fecha)}
              </span>
            </li>
          ))}
        </ul>
      </section>
      {abierto && <Apuntar {...abierto} cerrar={() => setAbierto(null)} hecho={() => (recargar(), historial.recargar())} />}
    </div>
  )
}
