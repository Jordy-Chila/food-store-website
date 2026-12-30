import { useEffect, type RefObject } from 'react'

const HEIGHT = 72
/** Altura de los textos de la cabecera: ahí se mira de qué color tienen que ser. */
const LINE = 36

/**
 * La franja de la cabecera copia los fondos que tiene debajo, con su frontera en el mismo punto.
 * Así parece transparente, pero tapa los textos que pasan por detrás.
 */
export function useHeaderStrip(strip: RefObject<HTMLDivElement>) {
  useEffect(() => {
    const root = document.documentElement.style
    let shown = ''
    const read = () => {
      const stops: string[] = []
      let ink = '#fff'
      for (const area of document.querySelectorAll<HTMLElement>('[data-fondo]')) {
        const box = area.getBoundingClientRect()
        if (box.bottom <= 0 || box.top >= HEIGHT) continue
        const [from, to] = [Math.max(0, box.top), Math.min(HEIGHT, box.bottom)].map((y) => `${y.toFixed(1)}px`)
        stops.push(`${area.dataset.fondo} ${from}`, `${area.dataset.fondo} ${to}`)
        if (box.top <= LINE && box.bottom > LINE) ink = area.dataset.tinta!
      }
      const next = stops.join(', ')
      if (next + ink === shown) return
      shown = next + ink
      strip.current!.style.background = next ? `linear-gradient(${next})` : 'none'
      root.setProperty('--cabecera-tinta', ink)
    }
    read()
    addEventListener('scroll', read, { passive: true })
    addEventListener('resize', read)
    return () => {
      removeEventListener('scroll', read)
      removeEventListener('resize', read)
      root.removeProperty('--cabecera-tinta')
    }
  }, [strip])
}
