import { Canvas } from '@react-three/fiber'
import { useRef } from 'react'
import { Scene } from './Scene'

/** Lienzo a pantalla completa, pegado al hero. Durante un vuelo pasa a fijo para llegar a la bolsa. */
export default function Stage() {
  const holder = useRef<HTMLDivElement>(null)
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden>
      <div ref={holder} className="sticky top-0 z-[2] h-svh w-full">
        <Canvas
          flat
          linear
          dpr={[1, 1]}
          resize={{ scroll: false }}
          gl={{ antialias: false, alpha: true, premultipliedAlpha: true, powerPreference: 'high-performance', stencil: false }}
          style={{ pointerEvents: 'none' }}
        >
          <Scene holder={holder} />
        </Canvas>
      </div>
    </div>
  )
}
