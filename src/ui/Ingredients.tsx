import { useEffect, useRef } from 'react'
import { FLAVORS } from '../flavor/flavors'
import { cssRgb } from '../flavor/mix'
import { flavor, onSabor, setSabor, useActive } from '../flavor/store'
import { CupTile } from './CupTile'
import { Slider } from './Slider'

const FILL = 0.74
const FLOOR = 0.05
/** Alturas del vaso (en vasos) donde empieza y acaba el líquido: las mismas que usa el shader. */
const LIQUID = { bottom: 0.055, top: 0.8, ice: 1.0 }
const live = () => flavor.state
const LAYER_COLORS = ['glass', 'liquidTop', 'liquidMid', 'liquidBottom'] as const

export function Ingredients() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const rows = useRef<(HTMLLIElement | null)[]>([])
  const bars = useRef<(HTMLSpanElement | null)[]>([])
  const active = useActive()
  const item = FLAVORS[active]

  useEffect(
    () =>
      onSabor((state) => {
        const [ice, ...liquids] = state.layers
        const heights = [LIQUID.ice - LIQUID.top, ...liquids.map((share) => (share / (1 - ice)) * (LIQUID.top - LIQUID.bottom))]
        heights.forEach((height, i) => {
          rows.current[i]!.style.height = `${height * FILL * 100}%`
          bars.current[i]!.style.background = cssRgb(state.colors[LAYER_COLORS[i]])
        })
      }),
    [],
  )

  return (
    <section id="ingredientes" data-fondo="var(--bg)" data-tinta="#fff" className="relative bg-fondo pb-20 pt-24 sm:pb-28 sm:pt-36" aria-labelledby="ingredientes-titulo">
      <div className="mx-auto grid max-w-[1500px] gap-x-10 gap-y-8 px-5 sm:px-[3.5vw] lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-center">
        <div>
          <h2 id="ingredientes-titulo" className="text-5xl font-extrabold leading-[1.02] text-tono text-balance sm:text-7xl">
            Qué lleva cada bebida
          </h2>
          <p className="mt-6 max-w-[34rem] text-lg text-pretty">
            Cada franja es un ingrediente, con su cantidad de verdad. Mueve el control para ver la receta de otra bebida.
          </p>
          <p className="mt-8 text-2xl font-extrabold sm:text-3xl" aria-live="polite">
            {item.fullName}
          </p>
          <div className="mt-2 max-w-xl">
            <Slider label="Bebida de la receta" onChange={(value) => setSabor(value)} />
          </div>
        </div>
        <div className="relative flex h-[min(120vw,38rem)] max-sm:-mx-5">
          <CupTile canvasRef={canvas} state={live} fill={FILL} floor={FLOOR} className="block h-full w-[52%] shrink-0" />
          <ol className="absolute inset-y-0 left-[53%] right-3 flex flex-col justify-end sm:left-[49%] sm:right-0" aria-label={`Receta de ${item.fullName}`}>
            {item.ingredients.map((ingredient, i) => (
              <li key={i} ref={(el) => void (rows.current[i] = el)} className="flex items-stretch gap-3 pb-[3px] sm:gap-5">
                <span ref={(el) => void (bars.current[i] = el)} className="w-3 shrink-0 rounded-[4px] ring-1 ring-white/25 ring-inset sm:w-5" />
                <span className="flex min-w-0 flex-1 flex-col justify-center leading-tight sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                  <span className="text-[15px] font-bold sm:text-2xl">{ingredient.name}</span>
                  <span className="text-sm tabular-nums sm:text-xl">{ingredient.amount}</span>
                </span>
              </li>
            ))}
            <li aria-hidden className="shrink-0" style={{ height: `${(FLOOR + LIQUID.bottom * FILL) * 100}%` }} />
          </ol>
        </div>
      </div>
    </section>
  )
}
