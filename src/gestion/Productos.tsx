import { useRef, useState } from 'react'
import { aCentimos, dinero } from '../../shared/factura'
import { puede } from '../../shared/permisos'
import { CATEGORIAS, type Categoria, type Producto, type Usuario } from '../../shared/tipos'
import { api, useDatos } from './api'
import { Buscador, Cabecera, Campo, Casilla, encaja, Existencias, Fallo, Formulario, Miniatura, Ventana } from './piezas'

const LADO = 1200

/** Reduce la foto antes de subirla: las del móvil pesan varios megas y en la web no hacen falta. */
async function reducir(archivo: File): Promise<Blob> {
  const imagen = await createImageBitmap(archivo).catch(() => {
    throw new Error('Esa imagen no se puede abrir. Prueba con una foto JPG, PNG o WebP.')
  })
  const escala = Math.min(1, LADO / Math.max(imagen.width, imagen.height))
  const lienzo = document.createElement('canvas')
  lienzo.width = Math.round(imagen.width * escala)
  lienzo.height = Math.round(imagen.height * escala)
  lienzo.getContext('2d')!.drawImage(imagen, 0, 0, lienzo.width, lienzo.height)
  return new Promise((bien, mal) => lienzo.toBlob((hecha) => (hecha ? bien(hecha) : mal(new Error('No se ha podido preparar la foto.'))), 'image/webp', 0.86))
}

const dondeSeVe = ({ clave, categoria }: Producto) =>
  clave && categoria === 'bebida' ? 'En el menú de la web, la foto sustituye al vaso dibujado.'
  : clave ? 'Se ve en el inventario y en facturación. En la web, las galletas las dibuja el configurador.'
  : 'Se ve en la web, en el inventario y en facturación.'

function Foto({ producto, cambiado }: { producto: Producto; cambiado: (nuevo: Producto) => void }) {
  const archivo = useRef<HTMLInputElement>(null)
  const [error, setError] = useState('')
  const [subiendo, setSubiendo] = useState(false)
  const hacer = async (tarea: () => Promise<Producto>) => {
    setSubiendo(true)
    setError('')
    try {
      cambiado(await tarea())
    } catch (fallo) {
      setError((fallo as Error).message)
    } finally {
      setSubiendo(false)
    }
  }
  return (
    <div className="flex flex-wrap items-center gap-5">
      <Miniatura producto={producto} className="size-32" />
      <div className="flex min-w-56 flex-1 flex-col items-start gap-2.5">
        <input
          ref={archivo}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          tabIndex={-1}
          aria-label={`Foto de ${producto.nombre}`}
          onChange={(evento) => {
            const elegida = evento.target.files?.[0]
            evento.target.value = ''
            if (elegida) void hacer(async () => api<Producto>('PUT', `productos/${producto.id}/foto`, await reducir(elegida)))
          }}
        />
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn" disabled={subiendo} onClick={() => archivo.current!.click()}>
            {subiendo ? 'Subiendo…' : producto.foto ? 'Cambiar foto' : 'Subir foto'}
          </button>
          {producto.foto && (
            <button type="button" className="btn" disabled={subiendo} onClick={() => hacer(() => api<Producto>('DELETE', `productos/${producto.id}/foto`))}>
              Quitar foto
            </button>
          )}
        </div>
        <p className="text-[15px] text-tenue text-pretty">{dondeSeVe(producto)}</p>
        <Fallo>{error}</Fallo>
      </div>
    </div>
  )
}

function Editar({ producto, todo, cerrar, cambiado }: { producto: Producto | null; todo: boolean; cerrar: () => void; cambiado: (nuevo: Producto) => void }) {
  const [actual, setActual] = useState(producto)
  const fijo = Boolean(actual?.clave)
  const guardar = async (d: FormData) => {
    const cambios: Record<string, unknown> = { descripcion: d.get('descripcion') }
    if (todo) {
      const precio = aCentimos(String(d.get('precio')))
      if (precio === null) throw new Error('Escribe el precio con números. Por ejemplo: 4,40')
      const minimo = Number(d.get('minimo'))
      Object.assign(cambios, { precio, minimo, visible: d.get('visible') === 'on' })
      if (!(fijo && actual!.categoria === 'bebida')) cambios.nombre = d.get('nombre')
      if (!fijo) cambios.categoria = d.get('categoria')
    }
    const nuevo = actual ? await api<Producto>('PATCH', `productos/${actual.id}`, cambios) : await api<Producto>('POST', 'productos', cambios)
    cambiado(nuevo)
    // Un producto recién creado sigue abierto para ponerle la foto.
    if (actual) cerrar()
    else setActual(nuevo)
  }
  const activar = async (activo: boolean) => {
    cambiado(await api<Producto>('PATCH', `productos/${actual!.id}`, { activo }))
    cerrar()
  }

  return (
    <Ventana titulo={actual?.nombre ?? 'Producto nuevo'} cerrar={cerrar}>
      <div className="flex flex-col gap-6">
        {!producto && actual && <p className="rounded-xl bg-suave px-4 py-3 font-semibold">Producto creado. Si quieres, ponle una foto.</p>}
        {actual && <Foto producto={actual} cambiado={(nuevo) => (setActual(nuevo), cambiado(nuevo))} />}
        <Formulario
          boton={actual ? 'Guardar cambios' : 'Crear producto'}
          enviar={guardar}
          extra={
            todo && actual && (
              <button type="button" className={`btn ${actual.activo ? 'btn-peligro' : ''}`} onClick={() => activar(!actual.activo)}>
                {actual.activo ? 'Retirar producto' : 'Volver a vender'}
              </button>
            )
          }
        >
          {todo && (
            <Campo titulo="Nombre" ayuda={fijo && actual!.categoria === 'bebida' ? 'Va dibujado en la escena 3D de la web, por eso no se cambia aquí.' : undefined}>
              <input name="nombre" className="entrada disabled:bg-suave" defaultValue={actual?.nombre} maxLength={60} disabled={fijo && actual!.categoria === 'bebida'} autoFocus={!actual} />
            </Campo>
          )}
          <Campo titulo="Descripción">
            <textarea name="descripcion" className="entrada min-h-28" defaultValue={actual?.descripcion} maxLength={400} />
          </Campo>
          {todo && (
            <>
              <div className="grid gap-5 sm:grid-cols-2">
                <Campo titulo="Precio en euros">
                  <input name="precio" className="entrada" inputMode="decimal" defaultValue={actual ? (actual.precio / 100).toFixed(2).replace('.', ',') : ''} placeholder="4,40" />
                </Campo>
                {!actual?.sale && (
                  <Campo titulo="Avisar cuando queden">
                    <input name="minimo" type="number" min={0} className="entrada" defaultValue={actual?.minimo ?? 5} />
                  </Campo>
                )}
                {actual?.sale && <input type="hidden" name="minimo" value={actual.minimo} />}
                {!fijo && (
                  <Campo titulo="Categoría">
                    <select name="categoria" className="entrada" defaultValue={actual?.categoria ?? 'pasteleria'}>
                      {(Object.keys(CATEGORIAS) as Categoria[]).map((id) => (
                        <option key={id} value={id}>
                          {CATEGORIAS[id]}
                        </option>
                      ))}
                    </select>
                  </Campo>
                )}
              </div>
              <Casilla nombre="visible" titulo="Se ve en la web" ayuda="Si lo desmarcas, solo lo ve tu equipo." marcada={actual?.visible ?? true} />
            </>
          )}
        </Formulario>
      </div>
    </Ventana>
  )
}

export function Productos({ usuario }: { usuario: Usuario }) {
  const todo = puede(usuario, 'productos')
  const { datos, error, recargar } = useDatos<Producto[]>('productos')
  const [buscado, setBuscado] = useState('')
  const [abierto, setAbierto] = useState<Producto | 'nuevo' | null>(null)
  const [retirados, setRetirados] = useState(false)
  const fuera = datos?.filter((p) => !p.activo).length ?? 0
  const lista = datos?.filter((p) => p.activo !== retirados && encaja(p.nombre, buscado)) ?? []

  return (
    <div className="flex flex-col gap-7">
      <Cabecera titulo="Productos" explica={todo ? 'Lo que cambies aquí se ve en la web al recargarla.' : 'Puedes cambiar la descripción y la foto de cada producto.'}>
        {todo && (
          <button type="button" className="btn btn-fuerte" onClick={() => setAbierto('nuevo')}>
            Añadir producto
          </button>
        )}
      </Cabecera>
      <Fallo>{error}</Fallo>
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-60 flex-1 sm:max-w-sm">
          <Buscador valor={buscado} cambiar={setBuscado} texto="Buscar un producto" />
        </div>
        {todo && (fuera > 0 || retirados) && (
          <button type="button" className="btn" onClick={() => setRetirados(!retirados)}>
            {retirados ? 'Ver los que se venden' : `Ver retirados (${fuera})`}
          </button>
        )}
      </div>
      {datos && !lista.length && <p className="text-lg">{buscado ? `Nada se llama «${buscado}».` : 'No hay productos retirados.'}</p>}
      <ul className="divide-y-2 divide-linea border-y-2 border-linea empty:hidden">
        {lista.map((p) => (
          <li key={p.id} className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-3 py-4 sm:grid-cols-[auto_1fr_auto_auto] sm:gap-x-6">
            <Miniatura producto={p} />
            <div className="min-w-0">
              <p className="text-xl leading-tight font-extrabold">{p.nombre}</p>
              <p className="mt-1 line-clamp-2 text-tenue">{p.descripcion || 'Sin descripción'}</p>
              {todo && (
                <p className="mt-1 text-[15px]">
                  <Existencias quedan={p.existencias} minimo={p.minimo} />
                  {!p.visible && <span className="text-tenue"> – Oculto en la web</span>}
                </p>
              )}
            </div>
            <span className="text-2xl font-extrabold tabular-nums max-sm:col-start-2">{dinero(p.precio)}</span>
            <button type="button" className="btn max-sm:col-start-2" onClick={() => setAbierto(p)} aria-label={`Editar ${p.nombre}`}>
              Editar
            </button>
          </li>
        ))}
      </ul>
      {abierto && <Editar producto={abierto === 'nuevo' ? null : abierto} todo={todo} cerrar={() => setAbierto(null)} cambiado={recargar} />}
    </div>
  )
}
