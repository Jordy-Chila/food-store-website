/** Lo que se puede elegir. Cada id es también el nombre de sus imágenes en public/miga/capas. */
export const MASAS = [
  { id: 'clasica', name: 'Clásica', detail: 'Mantequilla y pepitas de chocolate', color: '#c98a42' },
  { id: 'cacao', name: 'Cacao', detail: 'Cacao puro y chocolate blanco', color: '#4a2413' },
  { id: 'pistacho', name: 'Pistacho', detail: 'Pistacho molido y troceado', color: '#9aa653' },
  { id: 'red-velvet', name: 'Red velvet', detail: 'Cacao suave y chocolate blanco', color: '#a3262a' },
] as const

export const RELLENOS = [
  { id: 'chocolate', name: 'Chocolate', detail: 'Una onza fundida', color: '#5b2a14' },
  { id: 'nube', name: 'Nube', detail: 'Tostada por arriba', color: '#fff3e2' },
  { id: 'caramelo', name: 'Caramelo', detail: 'Con un punto de sal', color: '#d07a1c' },
  { id: 'frambuesa', name: 'Frambuesa', detail: 'Mermelada poco dulce', color: '#c11f45' },
] as const

export const TAPAS = [
  { id: 'entera', name: 'Entera', detail: 'Otra galleta encima' },
  { id: 'media', name: 'Media', detail: 'Se ve el relleno' },
  { id: 'sin', name: 'Sin tapa', detail: 'Todo a la vista' },
] as const

export type Cookie = {
  masa: (typeof MASAS)[number]['id']
  relleno: (typeof RELLENOS)[number]['id']
  tapa: (typeof TAPAS)[number]['id']
}

export const BOX_SIZE = 6

export const ALL_COOKIES: Cookie[] = MASAS.flatMap(({ id: masa }) => RELLENOS.flatMap(({ id: relleno }) => TAPAS.map(({ id: tapa }) => ({ masa, relleno, tapa }))))

/** Imágenes que forman una galleta, de abajo a arriba. El relleno cambia según la tapa que lo aprieta. */
export const layersOf = ({ masa, relleno, tapa }: Cookie): string[] => [
  `base-${masa}`,
  `relleno-${relleno}-${tapa}`,
  ...(tapa === 'sin' ? [] : [`tapa-${masa}-${tapa}`]),
]

const nameIn = (list: readonly { id: string; name: string }[], id: string) => list.find((item) => item.id === id)!.name

export const cookieName = ({ masa, relleno, tapa }: Cookie) =>
  `${nameIn(MASAS, masa)} con ${nameIn(RELLENOS, relleno).toLowerCase()}, ${{ entera: 'tapa entera', media: 'media tapa', sin: 'sin tapa' }[tapa]}`

export type Slot = { cookie: Cookie; key: number; turn: number } | null
export const EMPTY_BOX: readonly Slot[] = Array.from({ length: BOX_SIZE }, () => null)

/** Pone la galleta en el primer hueco libre. Con la caja llena devuelve la misma caja. */
export function placeCookie(slots: readonly Slot[], cookie: Cookie, key: number, random = Math.random): readonly Slot[] {
  const free = slots.indexOf(null)
  if (free < 0) return slots
  const turn = random() * 30 - 15
  return slots.map((slot, i) => (i === free ? { cookie, key, turn } : slot))
}

export const removeCookie = (slots: readonly Slot[], index: number): readonly Slot[] => slots.map((slot, i) => (i === index ? null : slot))

export const countCookies = (slots: readonly Slot[]) => slots.filter(Boolean).length
