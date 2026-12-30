import { useCallback, useEffect, useState } from 'react'

/** Se avisa cuando el servidor dice que la sesión ya no vale, para volver a la pantalla de acceso. */
export const SIN_SESION = 'shopeat:sin-sesion'

export async function api<T = unknown>(metodo: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE', camino: string, cuerpo?: unknown): Promise<T> {
  let respuesta: Response
  try {
    respuesta = await fetch(`/api/${camino}`, {
      method: metodo,
      headers: { 'x-shopeat': '1' },
      body: cuerpo instanceof Blob ? cuerpo : cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    })
  } catch {
    throw new Error('No hay conexión con el servidor. Comprueba la red y vuelve a intentarlo.')
  }
  const datos = await respuesta.json().catch(() => ({}))
  if (respuesta.ok) return datos as T
  if (respuesta.status === 401 && camino !== 'entrar') dispatchEvent(new Event(SIN_SESION))
  throw new Error(datos.error ?? 'Algo ha fallado. Vuelve a intentarlo.')
}

/** Lee del servidor y vuelve a leer cuando cambia el camino o cuando se pide. */
export function useDatos<T>(camino: string) {
  const [datos, setDatos] = useState<T | null>(null)
  const [error, setError] = useState('')
  const [vez, setVez] = useState(0)
  useEffect(() => {
    let vigente = true
    api<T>('GET', camino).then(
      (nuevos) => vigente && (setDatos(nuevos), setError('')),
      (fallo: Error) => vigente && setError(fallo.message),
    )
    return () => void (vigente = false)
  }, [camino, vez])
  return { datos, error, recargar: useCallback(() => setVez((n) => n + 1), []) }
}

/** La sección va en la dirección (#inventario), así que recargar o volver atrás funciona. */
export function useSeccion() {
  const leer = () => location.hash.slice(1)
  const [actual, setActual] = useState(leer)
  useEffect(() => {
    const cambio = () => setActual(leer())
    addEventListener('hashchange', cambio)
    return () => removeEventListener('hashchange', cambio)
  }, [])
  return actual
}
