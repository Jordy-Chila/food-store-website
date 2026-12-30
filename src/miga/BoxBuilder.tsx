import { gsap } from 'gsap'
import { useLayoutEffect, useRef, useState } from 'react'
import { addBox } from '../cart/store'
import { shop } from '../catalogo'
import { reducedMotion } from '../flavor/store'
import { bagPoint } from '../gl/director'
import { flightAt } from '../lib/motion'
import { formatPrice } from '../lib/pickup'
import { FitText } from '../ui/FitText'
import { CookieImage, layerUrl } from './CookieImage'
import { BOX_SIZE, EMPTY_BOX, MASAS, RELLENOS, TAPAS, cookieName, countCookies, placeCookie, removeCookie, type Cookie, type Slot } from './cookies'
import manifest from './manifest.json'

const { galleta: LAYER, caja: BOX } = manifest.capas
const percent = (value: number) => `${(value * 100).toFixed(3)}%`
const COOKIE_WIDTH = LAYER.lado / BOX.ancho
const COOKIE_HEIGHT = LAYER.lado / BOX.alto

type Choice = { id: string; name: string; detail: string; color?: string }

function Options<T extends string>({ title, name, items, value, onChange }: { title: string; name: string; items: readonly Choice[]; value: T; onChange: (id: T) => void }) {
  return (
    <fieldset>
      <legend className="flex w-full flex-wrap items-baseline gap-x-3 text-xl font-extrabold">
        {title}
        <span className="text-base font-medium">{items.find((item) => item.id === value)!.detail}</span>
      </legend>
      <div className="mt-2.5 flex flex-wrap gap-2">
        {items.map((item) => (
          <label key={item.id} className="opcion">
            <input type="radio" className="sr-only" name={name} value={item.id} checked={item.id === value} onChange={() => onChange(item.id as T)} />
            {item.color && <span className="size-5 rounded-full ring-1 ring-black/20 ring-inset" style={{ background: item.color }} />}
            {item.name}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/** La galleta que se está eligiendo. Al cambiar algo, solo entra la capa nueva. */
function Preview({ cookie }: { cookie: Cookie }) {
  const root = useRef<HTMLDivElement>(null)
  const seen = useRef<Set<string> | null>(null)
  useLayoutEffect(() => {
    const layers = [...root.current!.querySelectorAll<HTMLElement>('[data-capa]')]
    const before = seen.current
    seen.current = new Set(layers.map((el) => el.dataset.capa!))
    const fresh = layers.filter((el) => before && !before.has(el.dataset.capa!))
    if (reducedMotion || !fresh.length) return
    const tween = gsap.fromTo(fresh, { yPercent: -16, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.42, ease: 'back.out(1.6)', stagger: 0.05, clearProps: 'all' })
    return () => void tween.progress(1).kill()
  }, [cookie])
  return (
    <div ref={root} className="relative">
      <span className="absolute left-1/2 top-[66%] h-[30%] w-[84%] -translate-x-1/2 rounded-[50%] bg-[radial-gradient(closest-side,rgba(43,18,8,.55),transparent)]" />
      <CookieImage cookie={cookie} className="w-full" />
    </div>
  )
}

function Filled({ slot, index, onRemove }: { slot: NonNullable<Slot>; index: number; onRemove: () => void }) {
  const cookie = useRef<HTMLDivElement>(null)
  const shade = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    gsap.set(cookie.current, { rotation: slot.turn })
    if (reducedMotion) return
    const drop = gsap.timeline()
    drop
      .fromTo(cookie.current, { yPercent: -150, rotation: slot.turn * -1.6 }, { yPercent: 0, rotation: slot.turn, duration: 0.42, ease: 'power2.in' })
      .fromTo(shade.current, { opacity: 0, scale: 1.5 }, { opacity: 1, scale: 1, duration: 0.42, ease: 'power2.in' }, 0)
      .to(cookie.current, { scaleY: 0.92, scaleX: 1.04, duration: 0.08, ease: 'power1.out' })
      .to(cookie.current, { scaleY: 1, scaleX: 1, duration: 0.36, ease: 'elastic.out(1, 0.45)' })
    return () => void drop.kill()
  }, [slot.key, slot.turn])

  const [x, y] = BOX.huecos[index]
  return (
    <div className="absolute" style={{ left: percent(x - COOKIE_WIDTH / 2), top: percent(y - COOKIE_HEIGHT * LAYER.suelo), width: percent(COOKIE_WIDTH), height: percent(COOKIE_HEIGHT) }}>
      <span ref={shade} className="absolute left-[8%] top-[33%] h-[62%] w-[92%] rounded-[50%] bg-[radial-gradient(closest-side,rgba(43,18,8,.6),rgba(43,18,8,.35)_55%,transparent)]" />
      <div ref={cookie} style={{ transformOrigin: `50% ${percent(LAYER.suelo)}` }}>
        <CookieImage cookie={slot.cookie} />
      </div>
      <button type="button" data-quitar onClick={onRemove} aria-label={`Quitar ${cookieName(slot.cookie)}`} className="absolute right-[4%] top-[2%] z-10 grid size-11 cursor-pointer place-items-center">
        <svg viewBox="0 0 28 28" className="size-6 sm:size-7" aria-hidden>
          <circle cx="14" cy="14" r="14" className="fill-tinta" />
          <path d="M9.500 9.500l9 9m0-9l-9 9" stroke="#fff" strokeWidth="2.600" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  )
}

/** La caja vuela en parábola hasta la bolsa, igual que los vasos. */
function flyToBag(box: HTMLElement) {
  const land = () => dispatchEvent(new Event('bolsa:llega'))
  if (reducedMotion) return land()
  const start = box.getBoundingClientRect()
  const copy = box.cloneNode(true) as HTMLElement
  copy.querySelectorAll('[data-quitar]').forEach((el) => el.remove())
  copy.setAttribute('aria-hidden', 'true')
  Object.assign(copy.style, { position: 'fixed', left: '0', top: '0', width: `${start.width}px`, height: `${start.height}px`, margin: '0', zIndex: '25', pointerEvents: 'none' })
  document.body.append(copy)
  const from = { x: start.left + start.width / 2, y: start.top + start.height / 2 }
  const to = bagPoint()
  const flight = { t: 0 }
  gsap.to(flight, {
    t: 1,
    duration: 0.95,
    ease: 'power1.in',
    onUpdate: () => {
      const at = flightAt(from, to, flight.t, Math.max(60, innerHeight * 0.16))
      gsap.set(copy, { x: at.x - start.width / 2, y: at.y - start.height / 2, scale: 1 + (44 / start.width - 1) * flight.t ** 0.8, rotation: 24 * Math.sin(flight.t * Math.PI) })
    },
    onComplete: () => {
      copy.remove()
      land()
    },
  })
}

let nextKey = 1

export function BoxBuilder() {
  const [cookie, setCookie] = useState<Cookie>({ masa: 'clasica', relleno: 'nube', tapa: 'media' })
  const [slots, setSlots] = useState<readonly Slot[]>(EMPTY_BOX)
  const box = useRef<HTMLDivElement>(null)
  const count = countCookies(slots)
  const full = count === BOX_SIZE
  const missing = BOX_SIZE - count

  const buy = () => {
    if (!full || !shop.boxAvailable) return
    flyToBag(box.current!)
    addBox(slots.map((slot) => slot!.cookie))
    setSlots(EMPTY_BOX)
  }

  return (
    <section id="monta-tu-caja" data-fondo="#ff6b35" data-tinta="#2b1208" className="relative overflow-x-clip bg-naranja pb-20 pt-24 text-tinta sm:pb-28 sm:pt-24" aria-labelledby="caja-titulo">
      <div className="px-5 sm:px-[3.5vw]">
        <h2 id="caja-titulo" className="text-white" aria-label="Monta tu caja">
          <span className="hidden sm:block" aria-hidden>
            <FitText text="Monta tu caja" em={8.2} />
          </span>
          <span className="sm:hidden" aria-hidden>
            <FitText text="Monta" em={3.6} />
            <FitText text="tu caja" em={4.4} />
          </span>
        </h2>

        <p className="mt-4 max-w-[46rem] text-lg font-medium text-pretty sm:mt-5 sm:text-xl">Elige masa, relleno y tapa, y pon la galleta en la caja. Cuando haya {BOX_SIZE}, añádela a la bolsa. Pueden ser iguales o todas distintas.</p>
        <div className="mt-6 grid items-start gap-x-[3vw] gap-y-8 lg:grid-cols-[minmax(0,13fr)_minmax(0,12fr)]">
          <div className="grid items-center gap-x-8 gap-y-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div className="mx-auto w-[min(78vw,24rem)] sm:w-full sm:scale-110">
              <Preview cookie={cookie} />
            </div>
            <div className="flex flex-col gap-5">
              <Options title="Masa" name="masa" items={MASAS} value={cookie.masa} onChange={(masa) => setCookie({ ...cookie, masa })} />
              <Options title="Relleno" name="relleno" items={RELLENOS} value={cookie.relleno} onChange={(relleno) => setCookie({ ...cookie, relleno })} />
              <Options title="Tapa" name="tapa" items={TAPAS} value={cookie.tapa} onChange={(tapa) => setCookie({ ...cookie, tapa })} />
              <button type="button" className="boton-miga bg-white text-tinta" disabled={full} onClick={() => setSlots((now) => placeCookie(now, cookie, nextKey++))}>
                {full ? 'La caja está llena' : 'Poner en la caja'}
              </button>
            </div>
          </div>

          <div>
            <div ref={box} className="relative" style={{ aspectRatio: `${BOX.ancho} / ${BOX.alto}` }}>
              <img src={layerUrl('caja-sombra')} alt="" loading="lazy" className="absolute inset-0 size-full opacity-70" />
              <img src={layerUrl('caja-fondo')} alt="" loading="lazy" className="absolute inset-0 size-full" />
              {slots.map((slot, i) => slot && <Filled key={slot.key} slot={slot} index={i} onRemove={() => setSlots((now) => removeCookie(now, i))} />)}
              <img src={layerUrl('caja-frente')} alt="" loading="lazy" className="pointer-events-none absolute inset-0 size-full" />
              <span
                className="pointer-events-none absolute flex items-center justify-center text-[clamp(10px,1.7vw,26px)] font-black text-naranja"
                style={{ left: percent(BOX.pared.izquierda), right: percent(BOX.pared.izquierda), top: percent(BOX.pared.arriba), height: percent(BOX.pared.abajo - BOX.pared.arriba), fontVariationSettings: "'wdth' 150" }}
                aria-hidden
              >
                MIGA
              </span>
            </div>
            <div className="mt-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
              <div>
                <p className="text-5xl font-extrabold tabular-nums sm:text-6xl">{formatPrice(shop.boxPrice)}</p>
                <p className="mt-1 text-lg font-medium" aria-live="polite">
                  {full ? 'La caja está completa.' : count ? `La caja de ${BOX_SIZE}. Llevas ${count}.` : `La caja de ${BOX_SIZE} galletas.`}
                </p>
              </div>
              <button type="button" className="boton-miga bg-tinta text-white" disabled={!full || !shop.boxAvailable} onClick={buy}>
                {!shop.boxAvailable ? 'Hoy no quedan galletas' : full ? 'Añadir la caja a la bolsa' : missing === 1 ? 'Falta 1 galleta' : `Faltan ${missing} galletas`}
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
