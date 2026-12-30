import { useMemo, useRef } from 'react'
import { shop } from '../catalogo'
import { canOrder, FLAVORS, type Flavor } from '../flavor/flavors'
import { stateAt } from '../flavor/mix'
import { formatPrice } from '../lib/pickup'
import { CupTile } from './CupTile'
import { FitText } from './FitText'
import { order, saborOf } from './order'
import { ProductTile } from './ProductTile'

const FILL = 0.66
const FLOOR = 0.06

function MenuItem({ item, index }: { item: Flavor; index: number }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const state = useMemo(() => {
    const fixed = stateAt(saborOf(index))
    return () => fixed
  }, [index])
  const { bg, glow, word } = item.colors
  const ready = canOrder(item)

  return (
    <li
      className="relative overflow-hidden px-3 pb-4 pt-5 sm:px-7 sm:pb-7 sm:pt-8"
      style={{ '--bg': bg, '--word': word, background: `radial-gradient(90% 60% at 50% 60%, ${glow}, ${bg})` } as React.CSSProperties}
    >
      <h3 className="text-tono" aria-label={item.fullName}>
        <FitText text={item.name} em={3.15} />
      </h3>
      {item.photo ? (
        <img src={item.photo} alt="" loading="lazy" className="my-3 aspect-[4/5] w-full rounded-[22px] object-cover sm:aspect-square" />
      ) : (
        <CupTile canvasRef={canvas} state={state} fill={FILL} floor={FLOOR} className="relative -mt-[11%] block aspect-[4/5] w-full sm:-mt-[13%] sm:aspect-square" />
      )}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <span className="text-2xl font-extrabold tabular-nums sm:text-3xl">{formatPrice(item.price)}</span>
        <button
          type="button"
          className="boton max-sm:w-full"
          disabled={!ready}
          aria-label={ready ? `Añadir ${item.fullName} a la bolsa` : `${item.fullName}, hoy no queda`}
          onClick={(event) => order(index, { box: (canvas.current ?? event.currentTarget).getBoundingClientRect(), fill: FILL, floor: FLOOR })}
        >
          {ready ? 'Añadir' : 'Hoy no queda'}
        </button>
      </div>
    </li>
  )
}

const NUMBERS = ['Ninguna', 'Una', 'Dos', 'Tres', 'Cuatro', 'Cinco', 'Seis', 'Siete', 'Ocho', 'Nueve', 'Diez']

export function Menu() {
  const extras = shop.extras.filter((item) => item.drink)
  const prices = [...FLAVORS.filter((item) => !item.hidden), ...extras].map((item) => item.price)
  const samePrice = prices.every((price) => price === prices[0])
  return (
    <section id="menu" data-fondo="var(--bg)" data-tinta="#fff" className="relative bg-fondo" aria-labelledby="menu-titulo">
      <h2 id="menu-titulo" className="max-w-[18ch] px-5 pb-10 pt-24 text-4xl font-extrabold leading-[1.05] text-balance sm:px-[3.5vw] sm:pb-14 sm:pt-32 sm:text-6xl">
        {NUMBERS[prices.length] ?? prices.length} {prices.length === 1 ? 'bebida fría' : 'bebidas frías'}
        {prices.length > 1 && (samePrice ? `, todas a ${formatPrice(prices[0])}` : `, desde ${formatPrice(Math.min(...prices))}`)}
      </h2>
      <ul className="grid grid-cols-2 lg:grid-cols-3">
        {FLAVORS.map((item, i) => !item.hidden && <MenuItem key={item.id} item={item} index={i} />)}
        {extras.map((item) => (
          <ProductTile key={item.id} item={item} button="boton" className="px-3 pb-4 pt-5 sm:px-7 sm:pb-7 sm:pt-8" />
        ))}
      </ul>
    </section>
  )
}
