import { cloneElement, useEffect, useId, useRef, useState, type FormEvent, type ReactElement, type ReactNode } from 'react'
import { FLAVORS } from '../flavor/flavors'
import { CookieImage } from '../miga/CookieImage'

/** Formulario que enseña el fallo junto al botón y no deja enviar dos veces. */
export function Formulario({ enviar, boton, children, extra }: { enviar: (datos: FormData) => Promise<unknown>; boton: string; children: ReactNode; extra?: ReactNode }) {
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)
  const alEnviar = async (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault()
    if (enviando) return
    setEnviando(true)
    setError('')
    try {
      await enviar(new FormData(evento.currentTarget))
    } catch (fallo) {
      setError((fallo as Error).message)
    } finally {
      setEnviando(false)
    }
  }
  return (
    <form onSubmit={alEnviar} className="flex flex-col gap-5" noValidate>
      {children}
      <Fallo>{error}</Fallo>
      <div className="flex flex-wrap items-center gap-3">
        <button className="btn btn-fuerte" disabled={enviando}>
          {enviando ? 'Un momento…' : boton}
        </button>
        {extra}
      </div>
    </form>
  )
}

export const Fallo = ({ children }: { children?: ReactNode }) => (
  <p role="alert" className={children ? 'rounded-xl bg-red-50 px-4 py-3 font-semibold text-alerta' : 'hidden'}>
    {children}
  </p>
)

export function Campo({ titulo, ayuda, children }: { titulo: string; ayuda?: ReactNode; children: ReactElement<{ id?: string; 'aria-describedby'?: string }> }) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="font-bold">
        {titulo}
      </label>
      {cloneElement(children, { id, 'aria-describedby': ayuda ? `${id}-ayuda` : undefined })}
      {ayuda && (
        <span id={`${id}-ayuda`} className="text-[15px] text-tenue">
          {ayuda}
        </span>
      )}
    </div>
  )
}

export function Casilla({ nombre, titulo, ayuda, marcada }: { nombre: string; titulo: string; ayuda?: string; marcada: boolean }) {
  return (
    <label className="eleccion">
      <input type="checkbox" name={nombre} defaultChecked={marcada} />
      <span>
        <span className="block font-bold">{titulo}</span>
        {ayuda && <span className="block text-[15px] text-tenue">{ayuda}</span>}
      </span>
    </label>
  )
}

export function Ventana({ titulo, cerrar, children }: { titulo: string; cerrar: () => void; children: ReactNode }) {
  const caja = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialogo = caja.current!
    if (!dialogo.open) dialogo.showModal()
    return () => dialogo.close()
  }, [])
  return (
    <dialog ref={caja} className="ventana" aria-label={titulo} onCancel={(evento) => (evento.preventDefault(), cerrar())}>
      <div className="flex items-start justify-between gap-4 px-5 pt-5 sm:px-7 sm:pt-6">
        <h2 className="ancha pt-1 text-2xl leading-tight font-extrabold text-balance">{titulo}</h2>
        <button type="button" className="btn shrink-0" onClick={cerrar}>
          Cerrar
        </button>
      </div>
      <div className="px-5 pt-5 pb-6 sm:px-7 sm:pb-7">{children}</div>
    </dialog>
  )
}

/** Lo que se ve de un producto: su foto o, si no tiene, el dibujo con el que sale en la web. */
export function Miniatura({ producto, className = 'size-16' }: { producto: { foto: string | null; clave: string | null; nombre: string }; className?: string }) {
  const bebida = FLAVORS.find((f) => f.id === producto.clave)
  if (producto.foto) return <img src={producto.foto} alt="" className={`${className} shrink-0 rounded-2xl object-cover`} />
  return (
    <span aria-hidden className={`${className} grid shrink-0 place-items-center overflow-hidden rounded-2xl bg-suave`} style={bebida && { background: bebida.colors.bg }}>
      {bebida ? (
        <span className="h-[62%] w-[44%] rounded-t-[8%] rounded-b-[28%]" style={{ background: `linear-gradient(${bebida.colors.liquidTop}, ${bebida.colors.liquidMid} 55%, ${bebida.colors.liquidBottom})` }} />
      ) : producto.clave ? (
        <CookieImage cookie={producto.clave === 'caja' ? { masa: 'cacao', relleno: 'caramelo', tapa: 'media' } : { masa: 'clasica', relleno: 'nube', tapa: 'media' }} className="w-[92%]" />
      ) : (
        <span className="text-2xl font-extrabold text-tenue">{producto.nombre[0]?.toUpperCase()}</span>
      )}
    </span>
  )
}

export function Existencias({ quedan, minimo }: { quedan: number | null; minimo: number }) {
  if (quedan === null) return <span className="text-tenue">Sin contar</span>
  if (quedan === 0) return <span className="font-bold text-alerta">Agotado</span>
  if (quedan <= minimo) return <span className="font-bold text-poco">{quedan === 1 ? 'Queda 1' : `Quedan ${quedan}`}, repón pronto</span>
  return <span>Quedan {quedan}</span>
}

const sinTildes = (texto: string) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
export const encaja = (nombre: string, buscado: string) => sinTildes(nombre).includes(sinTildes(buscado.trim()))

export const Buscador = ({ valor, cambiar, texto }: { valor: string; cambiar: (valor: string) => void; texto: string }) => (
  <input type="search" className="entrada" value={valor} onChange={(evento) => cambiar(evento.target.value)} placeholder={texto} aria-label={texto} />
)

export const Cabecera = ({ titulo, explica, children }: { titulo: string; explica: string; children?: ReactNode }) => (
  <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
    <div>
      <h1 className="ancha text-3xl leading-tight font-extrabold sm:text-4xl">{titulo}</h1>
      <p className="mt-1.5 max-w-[60ch] text-lg text-tenue text-pretty">{explica}</p>
    </div>
    {children}
  </div>
)

const fechaCorta = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const fechaEntera = new Intl.DateTimeFormat('es-ES', { dateStyle: 'long', timeStyle: 'short' })
export const cuando = (iso: string) => fechaCorta.format(new Date(iso))
export const cuandoEntero = (iso: string) => fechaEntera.format(new Date(iso))
export const cuantos = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`
