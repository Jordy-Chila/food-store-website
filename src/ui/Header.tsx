import { AnimatePresence, LazyMotion, domAnimation, m, useAnimationControls } from 'framer-motion'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { changeExtra, changeQuantity, removeBox, useCart } from '../cart/store'
import { shop } from '../catalogo'
import { FLAVORS } from '../flavor/flavors'
import { formatPrice } from '../lib/pickup'
import { cookieName } from '../miga/cookies'
import { CookieImage } from '../miga/CookieImage'
import { useHeaderStrip } from './headerStrip'

function BagIcon() {
  return (
    <svg viewBox="0 0 28 28" className="size-7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" aria-hidden>
      <path d="M5 9.500h18l-1.500 14.500h-15z" />
      <path d="M9.500 12.500V8a4.500 4.500 0 0 1 9 0v4.500" />
    </svg>
  )
}

function Line({ name, count, change, picture }: { name: string; count: number; change: (delta: number) => void; picture: ReactNode }) {
  return (
    <li className="flex items-center gap-3">
      {picture}
      <span className="min-w-0 flex-1 font-bold leading-tight">{name}</span>
      <button type="button" className="size-11 cursor-pointer rounded-xl bg-neutral-100 text-xl focus-visible:outline-neutral-900" aria-label={`Quitar un ${name}`} onClick={() => change(-1)}>
        −
      </button>
      <span className="w-5 text-center tabular-nums">{count}</span>
      <button type="button" className="size-11 cursor-pointer rounded-xl bg-neutral-100 text-xl focus-visible:outline-neutral-900" aria-label={`Añadir otro ${name}`} onClick={() => change(1)}>
        +
      </button>
    </li>
  )
}

function Bag({ onClose }: { onClose: () => void }) {
  const { quantities, boxes, extras, pickup } = useCart()
  const lines = FLAVORS.map((item, i) => ({ item, i, count: quantities[i] })).filter((line) => line.count > 0)
  const total = lines.reduce((sum, { item, count }) => sum + item.price * count, 0) + extras.reduce((sum, { item, count }) => sum + item.price * count, 0) + boxes.length * shop.boxPrice

  return (
    <m.div
      id="bolsa-panel"
      role="dialog"
      aria-label="Tu bolsa"
      className="absolute right-0 top-[calc(100%+10px)] max-h-[calc(100svh-90px)] overflow-y-auto w-[min(23rem,calc(100vw-1.5rem))] origin-top-right rounded-[22px] bg-white p-5 text-neutral-900 shadow-2xl"
      initial={{ opacity: 0, scale: 0.92 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{ duration: 0.16 }}
      onKeyDown={(event) => event.key === 'Escape' && onClose()}
    >
      {lines.length + boxes.length + extras.length === 0 ? (
        <p>Tu bolsa está vacía. Elige una bebida o monta una caja de galletas.</p>
      ) : (
        <>
          <ul className="flex flex-col gap-3">
            {lines.map(({ item, i, count }) => (
              <Line
                key={item.id}
                name={item.fullName}
                count={count}
                change={(delta) => changeQuantity(i, delta)}
                picture={<span className="h-9 w-7 shrink-0 rounded-b-[9px] rounded-t-[4px]" style={{ background: `linear-gradient(${item.colors.liquidTop}, ${item.colors.liquidMid} 55%, ${item.colors.liquidBottom})` }} />}
              />
            ))}
            {extras.map(({ item, count }) => (
              <Line key={`extra-${item.id}`} name={item.name} count={count} change={(delta) => changeExtra(item, delta)} picture={item.photo && <img src={item.photo} alt="" className="size-9 shrink-0 rounded-lg object-cover" />} />
            ))}
            {boxes.map((box) => (
              <li key={box.id} className="flex items-center gap-3">
                <span className="grid w-[84px] shrink-0 grid-cols-3">
                  {box.cookies.map((cookie, i) => (
                    <CookieImage key={i} cookie={cookie} />
                  ))}
                </span>
                <span className="min-w-0 flex-1 leading-tight font-bold">
                  Caja de 6 galletas
                  <span className="sr-only">: {box.cookies.map(cookieName).join('; ')}</span>
                </span>
                <span className="tabular-nums">{formatPrice(shop.boxPrice)}</span>
                <button type="button" className="size-11 shrink-0 cursor-pointer rounded-xl bg-neutral-100 text-xl focus-visible:outline-neutral-900" aria-label="Quitar la caja de galletas" onClick={() => removeBox(box.id)}>
                  −
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-5 flex items-baseline justify-between text-2xl font-extrabold">
            <span>Total</span>
            <span className="tabular-nums">{formatPrice(total)}</span>
          </p>
          <p className="mt-1">Recógelo a las {pickup}.</p>
        </>
      )}
    </m.div>
  )
}

export function Header() {
  const { quantities, boxes, extras, notice } = useCart()
  const [open, setOpen] = useState(false)
  const count = quantities.reduce((a, b) => a + b, 0) + extras.reduce((sum, { count }) => sum + count, 0) + boxes.length
  const controls = useAnimationControls()
  const area = useRef<HTMLDivElement>(null)
  const strip = useRef<HTMLDivElement>(null)
  useHeaderStrip(strip)

  useEffect(() => {
    const land = () => void controls.start({ scale: [1, 1.28, 0.94, 1], rotate: [0, -9, 5, 0] }, { duration: 0.42 })
    const outside = (event: PointerEvent) => {
      if (!area.current?.contains(event.target as Node)) setOpen(false)
    }
    addEventListener('bolsa:llega', land)
    addEventListener('pointerdown', outside)
    return () => {
      removeEventListener('bolsa:llega', land)
      removeEventListener('pointerdown', outside)
    }
  }, [controls])

  return (
    <LazyMotion features={domAnimation} strict>
      {/* El fondo va aparte y por debajo de los vasos en vuelo, que pasan entre él y la bolsa. */}
      <div ref={strip} className="pointer-events-none fixed inset-x-0 top-0 z-20 h-[72px]" />
      <header className="pointer-events-none fixed inset-x-0 top-0 z-30 flex h-[72px] items-center justify-between px-5 text-[var(--cabecera-tinta,#fff)] sm:px-[3.5vw]">
        <a href="#recorrido" className="pointer-events-auto text-lg font-extrabold sm:text-2xl" style={{ fontVariationSettings: "'wdth' 125" }}>
          ShopEat
        </a>
        <div ref={area} className="pointer-events-auto relative flex items-center gap-1 sm:gap-4">
          <a href="#menu" className="px-1 py-3 text-[15px] font-semibold sm:px-2 sm:text-base">
            Bebidas
          </a>
          <a href="#galletas" className="mr-1.5 px-1 py-3 text-[15px] font-semibold sm:mr-0 sm:px-2 sm:text-base">
            Galletas
          </a>
          <m.button
            id="bolsa"
            type="button"
            animate={controls}
            aria-expanded={open}
            aria-controls="bolsa-panel"
            aria-label={`Bolsa: ${count} ${count === 1 ? 'artículo' : 'artículos'}`}
            onClick={() => setOpen((value) => !value)}
            className="relative grid size-12 cursor-pointer place-items-center rounded-2xl bg-white text-neutral-900"
          >
            <BagIcon />
            {count > 0 && (
              <span className="absolute -right-1.5 -top-1.5 grid min-w-6 place-items-center rounded-full bg-neutral-900 px-1.5 text-sm font-bold leading-6 text-white tabular-nums">{count}</span>
            )}
          </m.button>
          <AnimatePresence>{open && <Bag onClose={() => setOpen(false)} />}</AnimatePresence>
        </div>
      </header>
      <div className="pointer-events-none fixed inset-x-3 top-20 z-30 flex justify-end sm:inset-x-[3.5vw]" role="status" aria-live="polite">
        <AnimatePresence mode="popLayout">
          {notice && !open && (
            <m.div
              key={notice.id}
              initial={{ opacity: 0, y: -14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              className="rounded-[20px] bg-white px-5 py-3.5 text-neutral-900 shadow-2xl"
            >
              <p className="font-semibold">{notice.text}</p>
              <p className="text-2xl font-extrabold leading-tight">Recógelo a las {notice.time}</p>
            </m.div>
          )}
        </AnimatePresence>
      </div>
    </LazyMotion>
  )
}
