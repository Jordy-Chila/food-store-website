import { clamp, lerp, smoothstep } from '../lib/motion'
import { FLAVORS, LAST, type FlavorColors } from './flavors'

export type Rgb = [number, number, number]
export type FlavorState = {
  s: number
  /** Recorrido de 0 a 5: se detiene un poco en cada bebida. */
  travel: number
  from: number
  to: number
  blend: number
  /** Bebida que manda en textos y pedido: cambia a mitad de camino, a la ida y a la vuelta. */
  active: number
  price: number
  colors: Record<keyof FlavorColors, Rgb>
  /** Parte del vaso que ocupa cada ingrediente, de arriba abajo. Suma 1. */
  layers: number[]
}

export const COLOR_KEYS = Object.keys(FLAVORS[0].colors) as (keyof FlavorColors)[]

export const hexToRgb = (hex: string): Rgb => {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
const toGamma = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055)

const toOklab = (rgb: Rgb): Rgb => {
  const [r, g, b] = rgb.map(toLinear)
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ]
}

const fromOklab = ([L, a, b]: Rgb): Rgb => {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((c) => clamp(toGamma(clamp(c)))) as Rgb
}

const LAB = FLAVORS.map(
  (flavor) => Object.fromEntries(COLOR_KEYS.map((key) => [key, toOklab(hexToRgb(flavor.colors[key]))])) as Record<keyof FlavorColors, Rgb>,
)
const LAYERS = FLAVORS.map((flavor) => {
  const total = flavor.ingredients.reduce((sum, item) => sum + item.ml, 0)
  return flavor.ingredients.map((item) => item.ml / total)
})

/** Todo lo que se ve sale de aquí: un número de 0 a 1 entra y sale el estado completo de la bebida. */
export function stateAt(sabor: number): FlavorState {
  const s = clamp(sabor)
  const position = s * LAST
  const from = Math.min(Math.floor(position), LAST - 1)
  const to = from + 1
  const blend = smoothstep(0.16, 0.84, position - from)
  const colors = Object.fromEntries(
    COLOR_KEYS.map((key) => {
      const a = LAB[from][key]
      const b = LAB[to][key]
      return [key, fromOklab([lerp(a[0], b[0], blend), lerp(a[1], b[1], blend), lerp(a[2], b[2], blend)])]
    }),
  ) as Record<keyof FlavorColors, Rgb>

  return {
    s,
    travel: from + blend,
    from,
    to,
    blend,
    active: blend < 0.5 ? from : to,
    price: lerp(FLAVORS[from].price, FLAVORS[to].price, blend),
    colors,
    layers: LAYERS[from].map((layer, i) => lerp(layer, LAYERS[to][i], blend)),
  }
}

export const cssRgb = ([r, g, b]: Rgb) => `rgb(${Math.round(r * 255)} ${Math.round(g * 255)} ${Math.round(b * 255)})`
