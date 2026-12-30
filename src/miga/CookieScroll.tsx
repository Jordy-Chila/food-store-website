import { useCallback, useEffect, useRef } from 'react'
import { smoothstep } from '../lib/motion'
import { FitText } from '../ui/FitText'
import { CookiePainter, type Band } from './painter'
import { FRAMES } from './playhead'
import { captionOpacity, CAPTIONS, cloudShape, PANELS } from './script'
import { useScrollFrame, type Playhead } from './useScrollFrame'

/** Altura de la pantalla a la que está la galleta: ahí es donde un fondo «llega» a ella. */
const COOKIE_LINE = 0.6
const placeOf = (frame: number, line: number) => `calc(${frame / FRAMES} * (100% - 100svh) + ${line * 100}svh)`
const endOf = (i: number) => (i + 1 < PANELS.length ? placeOf(PANELS[i + 1].from, COOKIE_LINE) : '100%')

/** Cuánto se ve una frase según el sitio que tiene: nada si un rótulo la toca o si su fondo no la cubre entera. */
function room(caption: DOMRect, panel: DOMRect, words: DOMRect[]) {
  const gaps = words.filter((word) => word.left < caption.right && word.right > caption.left).map((word) => Math.max(word.top - caption.bottom, caption.top - word.bottom))
  return smoothstep(0, 32, Math.min(caption.top - panel.top, panel.bottom - caption.bottom, ...gaps))
}

/** Rótulo que pasa por detrás de la galleta. `frame`: cuándo queda a la altura `line` de la pantalla. */
function Passing({ frame, line = 0.17, children, className = '' }: { frame: number; line?: number; children: React.ReactNode; className?: string }) {
  return (
    <div className={`absolute inset-x-5 sm:inset-x-[3.5vw] ${className}`} style={{ top: placeOf(frame, line) }}>
      {children}
    </div>
  )
}

function Lines({ wide, tall }: { wide: [string, number][]; tall: [string, number][] }) {
  return (
    <span aria-hidden>
      {[{ lines: wide, show: 'hidden sm:block' }, { lines: tall, show: 'sm:hidden' }].map(({ lines, show }) => (
        <span key={show} className={show}>
          {lines.map(([text, em]) => (
            <FitText key={text} text={text} em={em} />
          ))}
        </span>
      ))}
    </span>
  )
}

export function CookieScroll() {
  const track = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const painter = useRef<CookiePainter | null>(null)
  const panels = useRef<(HTMLElement | null)[]>([])
  const word = useRef<HTMLSpanElement>(null)
  const captions = useRef<(HTMLParagraphElement | null)[]>([])

  const paint = useCallback((index: number, head: Playhead) => {
    const origin = canvas.current!.getBoundingClientRect().top
    const bands: Band[] = PANELS.map((panel, i) => {
      const box = panels.current[i]!.getBoundingClientRect()
      return { panel, top: box.top - origin, bottom: box.bottom - origin }
    }).filter((band) => band.bottom > 0 && band.top < canvas.current!.clientHeight)
    // Primero se mide todo y después se escribe, para no obligar al navegador a recolocar la página dos veces.
    const words = [...track.current!.querySelectorAll('.titular')].map((el) => el.getBoundingClientRect()).filter((box) => box.width > 0)
    const visible = CAPTIONS.map((caption, i) => {
      const opacity = captionOpacity(index + 1, caption)
      const panel = panels.current[PANELS.findIndex(({ id }) => id === caption.panel)]!
      return opacity && opacity * room(captions.current[i]!.getBoundingClientRect(), panel.getBoundingClientRect(), words)
    })
    const { width, height } = cloudShape(index + 1)
    // La palabra hace lo mismo que la nube: baja a la mitad y se ensancha, con el ancho de la propia letra.
    word.current!.style.fontVariationSettings = `'wdth' ${(88 * width).toFixed(2)}`
    word.current!.style.transform = `scaleY(${height.toFixed(4)})`
    captions.current.forEach((el, i) => {
      el!.style.opacity = String(visible[i])
      el!.style.visibility = visible[i] > 0.01 ? 'visible' : 'hidden'
    })
    return painter.current?.paint(index, head, bands) ?? false
  }, [])

  const playhead = useScrollFrame(track, { viewport: () => canvas.current!.clientHeight, onFrame: paint })

  useEffect(() => {
    let queued = 0
    // Varias imágenes pueden llegar en el mismo instante: se repinta una sola vez.
    const repaint = () => {
      queued ||= requestAnimationFrame(() => {
        queued = 0
        paint(Math.round(playhead.current.position), playhead.current)
      })
    }
    const near = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting || painter.current) return
        painter.current = new CookiePainter(canvas.current!, repaint)
        painter.current.request(Math.round(playhead.current.target))
      },
      { rootMargin: '150% 0px' },
    )
    near.observe(track.current!)
    const size = new ResizeObserver(() => {
      painter.current?.resize()
      repaint()
    })
    size.observe(canvas.current!)
    return () => {
      near.disconnect()
      size.disconnect()
      cancelAnimationFrame(queued)
      painter.current?.destroy()
      painter.current = null
    }
  }, [paint, playhead])

  return (
    <div ref={track} id="monta-la-galleta" className="relative h-[800svh]">
      {PANELS.map((panel, i) => (
        <section
          key={panel.id}
          ref={(el) => void (panels.current[i] = el)}
          data-fondo={panel.color}
          data-tinta={panel.ink}
          aria-labelledby={i ? `miga-${panel.id}` : undefined}
          aria-hidden={i ? undefined : true}
          className="absolute inset-x-0"
          style={{ top: i ? placeOf(panel.from, COOKIE_LINE) : 0, height: `calc(${endOf(i)} - ${i ? placeOf(panel.from, COOKIE_LINE) : '0px'} + 1px)`, background: panel.color, color: panel.ink }}
        >
          {panel.id === 'crema' && (
            <h3 id="miga-crema" className="sticky top-[84px] mx-5 text-center text-naranja sm:mx-[3.5vw]" aria-label="Nube">
              <span ref={word} className="titular inline-block origin-bottom text-[min(20vw,27svh)] sm:text-[min(22vw,27svh)] leading-[0.8]" aria-hidden>
                Nube
              </span>
            </h3>
          )}
        </section>
      ))}

      <Passing frame={92} className="text-crema">
        <h3 id="miga-chocolate" aria-label="Una onza entera, combinada con otra">
          <Lines wide={[['Una onza entera,', 9.6]]} tall={[['Una onza', 4.9], ['entera,', 4.2]]} />
        </h3>
      </Passing>
      <Passing frame={158} className="text-crema">
        <Lines wide={[['combinada con otra', 11.4]]} tall={[['combinada', 6], ['con otra', 5]]} />
      </Passing>
      <Passing frame={352} line={0.12} className="text-tinta">
        <h3 id="miga-caramelo" aria-label="Caramelo">
          <Lines wide={[['Caramelo', 5.4]]} tall={[['Caramelo', 5.4]]} />
        </h3>
      </Passing>

      <div className="pointer-events-none absolute inset-0">
        <canvas ref={canvas} className="sticky top-0 block h-svh w-full" role="img" aria-label="Una galleta que se va montando: chocolate fundido, nube tostada, caramelo y otra galleta encima" />
      </div>
      <div className="pointer-events-none absolute inset-0">
        <div className="sticky top-0 h-svh">
          {CAPTIONS.map(({ text, panel }, i) => (
            <p key={text} ref={(el) => void (captions.current[i] = el)} className="nota absolute inset-x-5 bottom-[7svh] sm:right-auto sm:left-[3.5vw]" style={{ visibility: i ? 'hidden' : 'visible', color: PANELS.find((p) => p.id === panel)!.ink }}>
              {text}
            </p>
          ))}
        </div>
      </div>
    </div>
  )
}
