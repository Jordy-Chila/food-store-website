import type { ProductoWeb } from '../shared/tipos'
import { FLAVORS } from './flavor/flavors'

/** Lo que se vende, según el panel. Sin servidor, la web sigue funcionando con los valores de siempre. */
export type Extra = { id: number; name: string; description: string; price: number; photo: string | null; available: boolean; drink: boolean }

export const shop = {
  boxPrice: 23,
  boxAvailable: true,
  extras: [] as Extra[],
}

export function applyCatalog(products: ProductoWeb[]) {
  shop.extras = []
  for (const { id, clave, nombre, descripcion, categoria, precio, foto, disponible, oculto } of products) {
    const drink = FLAVORS.find((item) => item.id === clave)
    if (drink) Object.assign(drink, { price: precio / 100, description: descripcion, photo: foto, available: disponible, hidden: oculto })
    else if (clave === 'caja') Object.assign(shop, { boxPrice: precio / 100, boxAvailable: disponible })
    else if (!clave) shop.extras.push({ id, name: nombre, description: descripcion, price: precio / 100, photo: foto, available: disponible, drink: categoria === 'bebida' })
  }
}

/** Se pide antes de pintar, para que ningún precio cambie a la vista. Si tarda, no se espera más. */
export async function loadCatalog() {
  try {
    const response = await fetch('/api/catalogo', { signal: AbortSignal.timeout(1500) })
    if (response.ok && response.headers.get('content-type')?.includes('json')) applyCatalog(await response.json())
  } catch {}
}
