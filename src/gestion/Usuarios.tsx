import { useState } from 'react'
import { QUE_HACE, ROLES, type Rol } from '../../shared/permisos'
import type { Ajustes as DatosAjustes, Usuario } from '../../shared/tipos'
import { api, useDatos } from './api'
import { Cabecera, Campo, Casilla, Fallo, Formulario, Ventana } from './piezas'
import { Clave } from './Puerta'

export const nombreRol = (rol: Rol) => rol[0].toUpperCase() + rol.slice(1)

function Persona({ persona, yo, cerrar, hecho }: { persona: Usuario | null; yo: Usuario; cerrar: () => void; hecho: () => void }) {
  const [rol, setRol] = useState<Rol>(persona?.rol ?? 'empleado')
  const soyYo = persona?.id === yo.id
  const terminar = () => {
    hecho()
    cerrar()
  }
  return (
    <Ventana titulo={persona?.nombre ?? 'Persona nueva'} cerrar={cerrar}>
      <Formulario
        boton={persona ? 'Guardar cambios' : 'Dar acceso'}
        enviar={async (d) => {
          const clave = String(d.get('clave'))
          const datos = { nombre: d.get('nombre'), ...(soyYo ? {} : { rol, factura: d.get('factura') === 'on' }), ...(clave || !persona ? { clave } : {}) }
          if (persona) await api('PATCH', `usuarios/${persona.id}`, datos)
          else await api('POST', 'usuarios', { ...datos, usuario: d.get('usuario') })
          terminar()
        }}
        extra={
          persona && !soyYo && (
            <button type="button" className={`btn ${persona.activo ? 'btn-peligro' : ''}`} onClick={() => api('PATCH', `usuarios/${persona.id}`, { activo: !persona.activo }).then(terminar)}>
              {persona.activo ? 'Quitar acceso' : 'Devolver acceso'}
            </button>
          )
        }
      >
        <Campo titulo="Nombre">
          <input name="nombre" className="entrada" defaultValue={persona?.nombre} maxLength={60} autoFocus={!persona} />
        </Campo>
        {persona ? (
          <p>
            Entra con el usuario <strong>{persona.usuario}</strong>.
          </p>
        ) : (
          <Campo titulo="Usuario para entrar" ayuda="Sin espacios ni tildes.">
            <input name="usuario" className="entrada" autoCapitalize="none" autoComplete="off" spellCheck={false} />
          </Campo>
        )}
        <Clave nombre="clave" titulo={persona ? 'Contraseña nueva (opcional)' : 'Contraseña'} nueva ayuda={persona ? 'Déjala vacía para no cambiarla.' : 'Al menos 10 caracteres. Dásela en persona; podrá cambiarla al entrar.'} />
        {soyYo ? (
          <p className="text-tenue">Tu propio rol no se cambia desde aquí, para que nadie se quede fuera por error.</p>
        ) : (
          <>
            <fieldset className="flex flex-col gap-2.5">
              <legend className="mb-1.5 font-bold">Qué puede hacer</legend>
              {ROLES.map((r) => (
                <label key={r} className="eleccion">
                  <input type="radio" name="rol" checked={rol === r} onChange={() => setRol(r)} />
                  <span>
                    <span className="block font-bold">{nombreRol(r)}</span>
                    <span className="block text-[15px] text-tenue">{QUE_HACE[r]}</span>
                  </span>
                </label>
              ))}
            </fieldset>
            {rol !== 'administrador' && <Casilla nombre="factura" titulo="Además, puede facturar" ayuda="Le abre el sistema de facturación. Anular facturas sigue siendo cosa del administrador." marcada={persona?.factura ?? false} />}
          </>
        )}
      </Formulario>
    </Ventana>
  )
}

export function Usuarios({ usuario }: { usuario: Usuario }) {
  const { datos, error, recargar } = useDatos<Usuario[]>('usuarios')
  const [abierta, setAbierta] = useState<Usuario | 'nueva' | null>(null)
  return (
    <div className="flex flex-col gap-7">
      <Cabecera titulo="Usuarios" explica="Quién entra y qué puede hacer cada persona.">
        <button type="button" className="btn btn-fuerte" onClick={() => setAbierta('nueva')}>
          Añadir persona
        </button>
      </Cabecera>
      <Fallo>{error}</Fallo>
      <ul className="divide-y-2 divide-linea border-y-2 border-linea empty:hidden">
        {datos?.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-4">
            <div className={p.activo ? '' : 'opacity-60'}>
              <p className="text-xl leading-tight font-extrabold">
                {p.nombre}
                {p.id === usuario.id && ' (tú)'}
              </p>
              <p className="mt-1 text-tenue">
                {p.activo ? `${nombreRol(p.rol)}${p.factura && p.rol !== 'administrador' ? ', y puede facturar' : ''}` : 'Sin acceso'}. Usuario: {p.usuario}
              </p>
            </div>
            <button type="button" className="btn" onClick={() => setAbierta(p)} aria-label={`Editar a ${p.nombre}`}>
              Editar
            </button>
          </li>
        ))}
      </ul>
      {abierta && <Persona persona={abierta === 'nueva' ? null : abierta} yo={usuario} cerrar={() => setAbierta(null)} hecho={recargar} />}
    </div>
  )
}

export function Ajustes() {
  const { datos, error, recargar } = useDatos<DatosAjustes>('ajustes')
  const [guardado, setGuardado] = useState(false)
  return (
    <div className="flex max-w-2xl flex-col gap-7">
      <Cabecera titulo="Datos de la factura" explica="Salen impresos en cada factura." />
      <Fallo>{error}</Fallo>
      {datos && (
        <Formulario
          boton="Guardar datos"
          extra={guardado && <span role="status" className="font-semibold">Guardado.</span>}
          enviar={async (d) => {
            setGuardado(false)
            const impuesto = Number(String(d.get('impuesto')).trim().replace(',', '.') || 0)
            if (Number.isNaN(impuesto)) throw new Error('Escribe el impuesto con números. Por ejemplo: 10')
            await api('PATCH', 'ajustes', { ...Object.fromEntries(d), impuesto })
            setGuardado(true)
            recargar()
          }}
        >
          <Campo titulo="Nombre del negocio">
            <input name="negocio" className="entrada" defaultValue={datos.negocio} maxLength={80} />
          </Campo>
          <Campo titulo="Identificador fiscal">
            <input name="documento" className="entrada" defaultValue={datos.documento} maxLength={40} />
          </Campo>
          <Campo titulo="Dirección">
            <input name="direccion" className="entrada" defaultValue={datos.direccion} maxLength={160} />
          </Campo>
          <Campo titulo="Impuesto incluido en los precios (%)" ayuda="Pregunta a tu asesor cuál te toca. Con 0, la factura no desglosa ninguno. Las facturas ya emitidas no cambian.">
            <input name="impuesto" className="entrada max-w-32" inputMode="decimal" defaultValue={String(datos.impuesto).replace('.', ',')} />
          </Campo>
        </Formulario>
      )}
    </div>
  )
}
