import { useEffect, useRef, type RefObject } from 'react'
import { reducedMotion } from '../flavor/store'
import { FRAMES, frameAt, stepPlayhead } from './playhead'

export type Playhead = { position: number; target: number }

type Options = {
  frames?: number
  /** Alto visible sobre el que se fija el lienzo; por defecto, la ventana. */
  viewport?: () => number
  /** Se llama una vez por refresco mientras hay scroll o queda distancia. Devuelve true si ha podido pintar algo. */
  onFrame: (index: number, playhead: Playhead) => boolean
}

/**
 * Convierte el scroll de una sección en un índice de fotograma.
 * El scroll marca el objetivo y el cabezal lo persigue; solo trabaja mientras queda distancia.
 */
export function useScrollFrame(track: RefObject<HTMLElement | null>, { frames = FRAMES, viewport, onFrame }: Options) {
  const playhead = useRef<Playhead>({ position: 0, target: 0 })
  const handlers = useRef({ viewport, onFrame })
  handlers.current = { viewport, onFrame }

  useEffect(() => {
    const head = playhead.current
    let raf = 0
    let last = 0
    let shown = false

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      // Hasta que se pinta el primero no hay nada que recorrer: se empieza donde esté el scroll.
      head.position = shown && !reducedMotion ? stepPlayhead(head.position, head.target, dt) : head.target
      shown = handlers.current.onFrame(Math.round(head.position), head) || shown
      raf = head.position === head.target ? 0 : requestAnimationFrame(tick)
    }

    const read = () => {
      const box = track.current!.getBoundingClientRect()
      const height = handlers.current.viewport?.() ?? innerHeight
      head.target = frameAt(-box.top / (box.height - height), frames)
      // Fuera de la vista no hay nada que animar ni que pintar.
      if (box.bottom < 0 || box.top > innerHeight) {
        head.position = head.target
        return
      }
      if (!raf) {
        last = performance.now()
        raf = requestAnimationFrame(tick)
      }
    }

    read()
    addEventListener('scroll', read, { passive: true })
    addEventListener('resize', read)
    return () => {
      cancelAnimationFrame(raf)
      removeEventListener('scroll', read)
      removeEventListener('resize', read)
    }
  }, [track, frames])

  return playhead
}
