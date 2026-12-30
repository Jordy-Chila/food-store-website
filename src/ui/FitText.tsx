import { useLayoutEffect, useRef } from 'react'
import { fitWidth } from '../lib/fitWidth'

/** Margen en blanco a cada lado de las letras de Anybody 800, en em, con el eje de ancho en 50 y en 150. */
const LEFT: Record<string, [number, number]> = { M: [0.007, 0.07], P: [0.007, 0.07], C: [0.008, 0.03], O: [0.007, 0.044], F: [0.008, 0.054], A: [0.005, 0.051], Á: [0.005, 0.051] }
const RIGHT: Record<string, [number, number]> = { A: [0.006, 0.049], O: [0.006, 0.05], S: [0.007, 0.075] }
const bearing = (table: typeof LEFT, letter: string, axis: number) => {
  const [narrow, wide] = table[letter] ?? [0.007, 0.05]
  return narrow + ((wide - narrow) * (axis - 50)) / 100
}

let fontsReady: Promise<unknown> | undefined
export const loadFonts = () => (fontsReady ??= document.fonts.load('800 100px "Anybody Variable"', 'MÁ').catch(() => undefined))

type Props = {
  text: string
  /** Ancho del texto medido en veces su altura: más alto, letras más anchas. */
  em: number
  className?: string
}

/** Texto que ocupa exactamente el ancho de su caja cambiando el ancho de la letra, no estirándola. */
export function FitText({ text, em, className = '' }: Props) {
  const box = useRef<HTMLSpanElement>(null)
  const inner = useRef<HTMLSpanElement>(null)

  useLayoutEffect(() => {
    const outer = box.current!
    const span = inner.current!
    const word = text.toUpperCase()

    const fit = () => {
      const target = outer.clientWidth
      if (!target) return
      const size = target / em
      outer.style.fontSize = `${size}px`
      span.style.transform = 'none'
      const inkWidth = (axis: number) => {
        span.style.fontVariationSettings = `'wdth' ${axis.toFixed(4)}`
        const blank = bearing(LEFT, word[0], axis) + bearing(RIGHT, word.at(-1)!, axis)
        return span.offsetWidth && span.getBoundingClientRect().width - blank * size
      }
      const result = fitWidth(inkWidth, target, 50, 150)
      span.style.fontVariationSettings = `'wdth' ${result.axis.toFixed(4)}`
      span.style.transform = `translateX(${-bearing(LEFT, word[0], result.axis) * size}px)`
      outer.dataset.intentos = String(result.tries)
      outer.dataset.ancho = result.width.toFixed(2)
    }

    fit()
    let alive = true
    void loadFonts().then(() => alive && fit())
    const observer = new ResizeObserver(fit)
    observer.observe(outer)
    return () => {
      alive = false
      observer.disconnect()
    }
  }, [text, em])

  return (
    <span ref={box} className={`titular block w-full ${className}`}>
      <span ref={inner} className="inline-block origin-left">
        {text}
      </span>
    </span>
  )
}
