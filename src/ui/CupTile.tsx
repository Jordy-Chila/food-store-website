import { useEffect, useRef, type RefObject } from 'react'
import type { FlavorState } from '../flavor/mix'
import { director } from '../gl/director'

type Props = {
  canvasRef: RefObject<HTMLCanvasElement>
  state: () => FlavorState
  fill: number
  floor: number
  className?: string
}

/** Un vaso dibujado por la escena principal y copiado aquí. Gira al pasar el ratón o al arrastrar. */
export function CupTile({ canvasRef, state, fill, floor, className }: Props) {
  const turn = useRef({ now: 0, target: 0 })

  useEffect(() => {
    const canvas = canvasRef.current!
    const tile = {
      canvas,
      state,
      fill,
      floor,
      visible: false,
      spin: () => (turn.current.now += (turn.current.target - turn.current.now) * 0.14),
    }
    director.tiles.add(tile)
    const observer = new IntersectionObserver(([entry]) => (tile.visible = entry.isIntersecting), { rootMargin: '80px' })
    observer.observe(canvas)
    return () => {
      observer.disconnect()
      director.tiles.delete(tile)
    }
  }, [canvasRef, state, fill, floor])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className={`touch-pan-y ${className ?? ''}`}
      onPointerMove={(event) => {
        const box = event.currentTarget.getBoundingClientRect()
        turn.current.target = -((event.clientX - box.left) / box.width - 0.5) * 4.2
      }}
      onPointerLeave={() => (turn.current.target = 0)}
    />
  )
}
