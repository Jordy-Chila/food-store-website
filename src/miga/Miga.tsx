import { shop } from '../catalogo'
import { FitText } from '../ui/FitText'
import { ProductTile } from '../ui/ProductTile'
import { BoxBuilder } from './BoxBuilder'
import { CookieScroll } from './CookieScroll'

/** Lo que se ha añadido desde el panel y no es una bebida. Sin nada que enseñar, no aparece. */
function Counter() {
  const items = shop.extras.filter((item) => !item.drink)
  if (!items.length) return null
  return (
    <section data-fondo="#f5f1e8" data-tinta="#2b1208" className="bg-crema px-5 pt-20 pb-20 text-tinta sm:px-[3.5vw] sm:pt-28 sm:pb-28" aria-labelledby="mostrador-titulo">
      <h2 id="mostrador-titulo" className="max-w-[18ch] text-4xl leading-[1.05] font-extrabold text-balance sm:text-6xl">
        También en el mostrador
      </h2>
      <ul className="mt-10 grid gap-x-8 gap-y-12 sm:mt-14 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => (
          <ProductTile key={item.id} item={item} button="boton-miga bg-tinta text-white" />
        ))}
      </ul>
    </section>
  )
}

export function Miga() {
  return (
    <div id="galletas" className="relative overflow-x-clip">
      <section data-fondo="#ff6b35" data-tinta="#2b1208" className="relative bg-naranja px-5 pt-24 text-tinta sm:px-[3.5vw] sm:pt-28" aria-labelledby="miga-titulo">
        <p className="text-4xl font-black sm:text-5xl" style={{ fontVariationSettings: "'wdth' 150" }}>
          MIGA
        </p>
        <h2 id="miga-titulo" className="mt-5 text-white sm:mt-7" aria-label="Hecha para derretirse">
          <span className="hidden sm:block" aria-hidden>
            <FitText text="Hecha para" em={6.6} />
            <FitText text="derretirse" em={6.1} />
          </span>
          <span className="sm:hidden" aria-hidden>
            <FitText text="Hecha" em={3.5} />
            <FitText text="para" em={2.9} />
            <FitText text="derretirse" em={6.1} />
          </span>
        </h2>
        <div className="mt-6 flex flex-wrap items-center justify-between gap-x-10 gap-y-4 text-lg font-medium sm:mt-8">
          <p className="max-w-[32rem] text-pretty">Son nuestras galletas rellenas, para acompañar la bebida o llevarte una caja. Sigue bajando y mira cómo se hace una.</p>
          <a href="#monta-tu-caja" className="boton-miga bg-tinta text-white">
            Monta tu caja
          </a>
        </div>
      </section>
      <CookieScroll />
      <BoxBuilder />
      <Counter />
    </div>
  )
}
