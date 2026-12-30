import { useCallback, useEffect, useState, type ReactNode } from 'react'
import type { Usuario, Yo } from '../../shared/tipos'
import { api, SIN_SESION, useSeccion } from './api'
import { Campo, Fallo, Formulario, Ventana } from './piezas'

const Marca = ({ sistema }: { sistema: string }) => (
  <a href="/" className="ancha text-xl leading-none font-extrabold sm:text-2xl" title="Ir a la web">
    ShopEat <span className="font-medium opacity-80">{sistema}</span>
  </a>
)

function Clave({ nombre, titulo, nueva, ayuda }: { nombre: string; titulo: string; nueva?: boolean; ayuda?: string }) {
  const [ver, setVer] = useState(false)
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={nombre} className="font-bold">
        {titulo}
      </label>
      <div className="relative">
        <input id={nombre} name={nombre} type={ver ? 'text' : 'password'} className="entrada pr-20" autoComplete={nueva ? 'new-password' : 'current-password'} required />
        <button type="button" className="absolute inset-y-0 right-1 cursor-pointer px-3 font-bold" onClick={() => setVer(!ver)} aria-label={ver ? 'Ocultar la contraseña' : 'Ver la contraseña'}>
          {ver ? 'Ocultar' : 'Ver'}
        </button>
      </div>
      {ayuda && <span className="text-[15px] text-tenue">{ayuda}</span>}
    </div>
  )
}

/** Pantalla de acceso. La primera vez, crea la cuenta de quien administra. */
function Acceso({ sistema, primerUso, entrar }: { sistema: string; primerUso: Yo['primerUso']; entrar: (usuario: Usuario) => void }) {
  const campoUsuario = <input name="usuario" className="entrada" autoComplete="username" autoCapitalize="none" spellCheck={false} autoFocus={!primerUso} required />
  return (
    <div className="grid min-h-dvh lg:grid-cols-[5fr_6fr]">
      <div className="flex flex-col justify-between gap-10 bg-marca px-6 py-7 text-marca-tinta sm:px-10 lg:py-10">
        <Marca sistema={sistema} />
        <p className="ancha max-w-[14ch] text-4xl leading-[1.05] font-extrabold text-balance sm:text-5xl lg:pb-6 lg:text-6xl">{primerUso ? 'Crea la primera cuenta' : 'Acceso para el equipo'}</p>
      </div>
      <div className="flex items-start px-6 py-9 sm:px-10 lg:items-center lg:px-16">
        <div className="w-full max-w-md">
          {primerUso === 'web' ? (
            <Formulario
              boton="Crear cuenta y entrar"
              enviar={async (d) => {
                if (d.get('clave') !== d.get('repetida')) throw new Error('Las dos contraseñas no son iguales.')
                entrar(await api<Usuario>('POST', 'primer-uso', Object.fromEntries(d)))
              }}
            >
              <p className="text-lg text-pretty">Será la cuenta de administrador: la que puede hacerlo todo y da acceso a los demás. Solo se crea una vez y solo desde este equipo.</p>
              <Campo titulo="Tu nombre">
                <input name="nombre" className="entrada" autoComplete="name" autoFocus required />
              </Campo>
              <Campo titulo="Usuario para entrar" ayuda="Sin espacios ni tildes. Por ejemplo, tu nombre.">
                {campoUsuario}
              </Campo>
              <Clave nombre="clave" titulo="Contraseña" nueva ayuda="Al menos 10 caracteres." />
              <Clave nombre="repetida" titulo="Repite la contraseña" nueva />
            </Formulario>
          ) : primerUso === 'consola' ? (
            <p className="text-lg text-pretty">
              Todavía no hay ninguna cuenta. Por seguridad, la primera se crea en el equipo donde está la web, con la orden <code className="rounded-md bg-suave px-1.5 py-0.5 font-mono text-base">npm run crear-admin</code>. Después, recarga esta página.
            </p>
          ) : (
            <Formulario boton="Entrar" enviar={async (d) => entrar(await api<Usuario>('POST', 'entrar', Object.fromEntries(d)))}>
              <Campo titulo="Usuario">{campoUsuario}</Campo>
              <Clave nombre="clave" titulo="Contraseña" />
              <p className="text-[15px] text-tenue">¿No la recuerdas? Quien administra puede ponerte una nueva.</p>
            </Formulario>
          )}
        </div>
      </div>
    </div>
  )
}

function MiClave({ cerrar }: { cerrar: () => void }) {
  const [hecho, setHecho] = useState(false)
  return (
    <Ventana titulo="Cambiar mi contraseña" cerrar={cerrar}>
      {hecho ? (
        <p className="text-lg">Contraseña cambiada. Si tenías la sesión abierta en otro sitio, allí se ha cerrado.</p>
      ) : (
        <Formulario
          boton="Cambiar contraseña"
          enviar={async (d) => {
            await api('POST', 'mi-clave', Object.fromEntries(d))
            setHecho(true)
          }}
        >
          <Clave nombre="actual" titulo="Contraseña actual" />
          <Clave nombre="nueva" titulo="Contraseña nueva" nueva ayuda="Al menos 10 caracteres." />
        </Formulario>
      )}
    </Ventana>
  )
}

export type Seccion = { id: string; nombre: string; pantalla: ReactNode }

/** Pide el acceso y, con la sesión abierta, dibuja el marco común: secciones, quién eres y salir. */
export function Puerta({ sistema, secciones, otro }: {
  sistema: string
  secciones: (usuario: Usuario) => Seccion[]
  otro: (usuario: Usuario) => { nombre: string; camino: string } | null
}) {
  const elegida = useSeccion()
  const [yo, setYo] = useState<Yo | null>(null)
  const [error, setError] = useState('')
  const [cambiando, setCambiando] = useState(false)
  const preguntar = useCallback(() => {
    api<Yo>('GET', 'yo').then((quien) => (setYo(quien), setError('')), (fallo: Error) => setError(fallo.message))
  }, [])

  useEffect(() => {
    preguntar()
    const fuera = () => setYo({ usuario: null, primerUso: null })
    addEventListener(SIN_SESION, fuera)
    return () => removeEventListener(SIN_SESION, fuera)
  }, [preguntar])

  if (error && !yo)
    return (
      <div className="mx-auto flex max-w-lg flex-col items-start gap-4 px-6 py-16">
        <Fallo>{error}</Fallo>
        <button type="button" className="btn" onClick={preguntar}>
          Volver a intentar
        </button>
      </div>
    )
  if (!yo) return null
  if (!yo.usuario) return <Acceso sistema={sistema} primerUso={yo.primerUso} entrar={(usuario) => setYo({ usuario, primerUso: null })} />

  const usuario = yo.usuario
  const suyas = secciones(usuario)
  const actual = suyas.find((s) => s.id === elegida) ?? suyas[0]
  const vecino = otro(usuario)
  return (
    <>
      <header className="bg-marca text-marca-tinta print:hidden">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 pt-4 sm:px-8">
          <Marca sistema={sistema} />
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[15px] font-semibold">
            <span>
              {usuario.nombre} <span className="font-normal opacity-80">({usuario.rol})</span>
            </span>
            <button type="button" className="cursor-pointer py-2 underline underline-offset-4" onClick={() => setCambiando(true)}>
              Mi contraseña
            </button>
            <button type="button" className="cursor-pointer py-2 underline underline-offset-4" onClick={() => api('POST', 'salir').finally(() => setYo({ usuario: null, primerUso: null }))}>
              Salir
            </button>
          </div>
        </div>
        <nav aria-label="Secciones" className="mx-auto flex max-w-[1280px] flex-wrap gap-1 px-2 py-3 sm:px-7">
          {suyas.map(({ id, nombre }) => (
            <a key={id} href={`#${id}`} className="pestana" aria-current={id === actual.id ? 'page' : undefined}>
              {nombre}
            </a>
          ))}
          {vecino && (
            <a href={vecino.camino} className="pestana underline underline-offset-4 sm:ml-auto">
              {vecino.nombre}
            </a>
          )}
        </nav>
      </header>
      <main className="mx-auto max-w-[1280px] px-4 py-8 sm:px-8 sm:py-10">
        {actual?.pantalla ?? (
          <p className="max-w-[60ch] text-lg text-pretty">Tu rol no incluye {sistema.toLowerCase()}. Si lo necesitas, pídeselo a quien administra ShopEat.</p>
        )}
      </main>
      {cambiando && <MiClave cerrar={() => setCambiando(false)} />}
    </>
  )
}

export { Clave }
