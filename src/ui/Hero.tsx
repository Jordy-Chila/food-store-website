import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { canOrder, FLAVORS, LAST } from '../flavor/flavors'
import { onSabor, reducedMotion } from '../flavor/store'
import { director } from '../gl/director'
import { heroLayout } from '../gl/layout'
import { formatPrice } from '../lib/pickup'
import { smoothstep, wave } from '../lib/motion'
import { FitText, loadFonts } from './FitText'
import { order } from './order'
import { Slider } from './Slider'

const Stage = lazy(() => import('../gl/Stage'))

/** Lleva el scroll al punto del recorrido; el sabor se lee siempre del scroll. */
export function scrollToSabor(value: number, smooth: boolean) {
  const track = document.getElementById('recorrido')!
  const screen = track.clientHeight / FLAVORS.length
  scrollTo({ top: track.offsetTop + value * screen * LAST, behavior: smooth && !reducedMotion ? 'smooth' : 'instant' })
}

/** Los seis nombres miden lo mismo, así que uno puede llenarse sobre otro como un líquido. */
function Words() {
  const items = useRef<(HTMLDivElement | null)[]>([])
  const frame = useRef<HTMLDivElement>(null)
  const [em, setEm] = useState(3.4)

  useEffect(() => {
    const place = () => {
      const el = frame.current!
      const layout = heroLayout(el.parentElement!.clientWidth, el.parentElement!.clientHeight)
      el.style.left = el.style.right = `${layout.margin}px`
      el.style.top = `${layout.wordTop}px`
      setEm(layout.wordWidth / layout.fontSize)
    }
    place()
    addEventListener('resize', place)
    return () => removeEventListener('resize', place)
  }, [])

  useEffect(
    () =>
      onSabor(({ from, to, blend, travel }) => {
        const swell = 7 * Math.sin(blend * Math.PI)
        const surface = Array.from({ length: 25 }, (_, i) => {
          const x = i / 24
          const y = 106 - blend * 112 + swell * wave(x * Math.PI * 2, travel * 2.5, 0)
          return [x * 104 - 2, y]
        })
        const line = surface.map(([x, y]) => `${x.toFixed(2)}% ${y.toFixed(2)}%`)
        items.current.forEach((el, i) => {
          if (!el) return
          const shown = (i === from && blend < 1) || (i === to && blend > 0)
          el.style.visibility = shown ? 'visible' : 'hidden'
          if (!shown) return
          if (blend === 0 || blend === 1) el.style.clipPath = 'none'
          else if (i === from) el.style.clipPath = `polygon(-2% -20%, ${line.join(', ')}, 102% -20%)`
          else el.style.clipPath = `polygon(-2% 130%, ${line.join(', ')}, 102% 130%)`
        })
      }),
    [],
  )

  return (
    <div ref={frame} className="absolute text-tono" aria-hidden>
      {FLAVORS.map((item, i) => (
        <div key={item.id} ref={(el) => void (items.current[i] = el)} className="absolute inset-x-0 top-0" style={{ visibility: i ? 'hidden' : 'visible' }}>
          <FitText text={item.name} em={em} />
        </div>
      ))}
    </div>
  )
}

/** Zona de agarre del vaso: arrastrar en horizontal lo gira, en vertical sigue el scroll. */
function DragPad() {
  const last = useRef({ x: 0, time: 0 })
  const release = () => {
    director.drag.held = false
    if (performance.now() - last.current.time > 90) director.drag.velocity = 0
  }
  return (
    <div
      className="pointer-events-auto absolute left-1/2 top-[22%] h-[58%] w-[min(62vw,26rem)] -translate-x-1/2 cursor-grab touch-pan-y select-none active:cursor-grabbing"
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId)
        director.drag.held = true
        director.drag.velocity = 0
        last.current = { x: event.clientX, time: performance.now() }
      }}
      onPointerMove={(event) => {
        if (!director.drag.held) return
        const now = performance.now()
        const delta = -(event.clientX - last.current.x) / (event.currentTarget.clientWidth * 0.42)
        director.drag.angle += delta
        director.drag.velocity = delta / Math.max(0.008, (now - last.current.time) / 1000)
        last.current = { x: event.clientX, time: now }
      }}
      onPointerUp={release}
      onPointerCancel={release}
    />
  )
}

/** Lo que se lee de una bebida. No se mueve: aparece cuando el vaso ya es suyo y se va antes de que cambie. */
function Drink({ index }: { index: number }) {
  const item = FLAVORS[index]
  const panel = useRef<HTMLElement>(null)

  useEffect(
    () =>
      onSabor((state) => {
        const visible = 1 - smoothstep(0.1, 0.4, Math.abs(state.travel - index))
        panel.current!.style.opacity = String(visible)
        panel.current!.style.visibility = visible > 0.01 ? 'visible' : 'hidden'
      }),
    [index],
  )

  return (
    <section
      ref={panel}
      aria-labelledby={`bebida-${item.id}`}
      className="absolute inset-x-0 bottom-[84px] flex flex-col gap-3 px-5 sm:bottom-32 sm:flex-row sm:items-end sm:justify-between sm:px-[3.5vw]"
      style={{ visibility: index ? 'hidden' : 'visible' }}
    >
      <h2 id={`bebida-${item.id}`} className="sr-only">
        {item.fullName}
      </h2>
      <div className="max-w-[21rem]">
        {!index && <p className="text-lg leading-tight font-extrabold text-tono text-balance sm:mb-2 sm:text-2xl">Bebidas frías y galletas, listas en 15 minutos</p>}
        {item.companion && <p className="text-xl font-extrabold text-tono sm:text-3xl">{item.companion}</p>}
        <p className="mt-1 text-base text-pretty sm:text-lg">{item.description}</p>
      </div>
      <div className="flex items-center justify-between gap-5 sm:flex-col sm:items-end sm:gap-3">
        <span className="text-4xl font-extrabold tabular-nums sm:text-5xl">{formatPrice(item.price)}</span>
        <button type="button" className="boton pointer-events-auto" disabled={!canOrder(item)} onClick={() => order(index)}>
          {canOrder(item) ? 'Añadir a la bolsa' : 'Hoy no queda'}
        </button>
      </div>
    </section>
  )
}

const canUseWebGL = () => {
  try {
    return Boolean(document.createElement('canvas').getContext('webgl2'))
  } catch {
    return false
  }
}

export function Hero() {
  const [scene, setScene] = useState(false)
  const track = useRef<HTMLDivElement>(null)
  const texts = useRef<HTMLDivElement>(null)

  useEffect(() => {
    // Al salir, textos y control se apagan antes de llegar a la cabecera: así no se cruzan con ella.
    const leave = () => {
      const left = track.current!.getBoundingClientRect().bottom / innerHeight
      const opacity = smoothstep(0.52, 0.8, left)
      texts.current!.style.opacity = String(opacity)
      texts.current!.style.visibility = opacity > 0.01 ? 'visible' : 'hidden'
    }
    leave()
    addEventListener('scroll', leave, { passive: true })
    addEventListener('resize', leave)
    return () => {
      removeEventListener('scroll', leave)
      removeEventListener('resize', leave)
    }
  }, [])

  useEffect(() => {
    // La etiqueta del vaso se escribe con la fuente, así que hay que tenerla antes.
    let alive = true
    if (canUseWebGL()) void loadFonts().then(() => alive && setScene(true))
    const point = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return
      director.pointer.x = (event.clientX / innerWidth) * 2 - 1
      director.pointer.y = 1 - (event.clientY / innerHeight) * 2
    }
    if (!reducedMotion) addEventListener('pointermove', point, { passive: true })
    return () => {
      alive = false
      removeEventListener('pointermove', point)
    }
  }, [])

  return (
    <div ref={track} id="recorrido" className="relative" style={{ height: `${FLAVORS.length * 100}svh` }}>
      <div className="pointer-events-none absolute inset-0">
        <div
          className="sticky top-0 z-[1] h-svh overflow-hidden"
          style={{ background: 'radial-gradient(75vmax 62vmax at 50% 58%, var(--glow), var(--bg) 72%)' }}
        >
          <Words />
        </div>
      </div>
      {scene && (
        <Suspense fallback={null}>
          <Stage />
        </Suspense>
      )}
      <div className="pointer-events-none absolute inset-0">
        <div ref={texts} className="sticky top-0 z-[4] h-svh">
          <DragPad />
          {FLAVORS.map((item, i) => (
            <Drink key={item.id} index={i} />
          ))}
          <div className="pointer-events-auto absolute inset-x-5 bottom-5 mx-auto max-w-3xl sm:bottom-6">
            <Slider label="Elige tu bebida" onChange={scrollToSabor} />
          </div>
        </div>
      </div>
    </div>
  )
}
