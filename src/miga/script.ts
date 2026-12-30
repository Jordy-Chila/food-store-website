/** Momentos de la secuencia que la página necesita conocer. Deben coincidir con blender/guion.py. */
import { lerp, smoothstep } from '../lib/motion'

const LANDS = 222
const MELTS = [250, 298] as const
const BOUNCE: [number, number][] = [[LANDS, 1], [LANDS + 4, 0.73], [LANDS + 10, 1.08], [LANDS + 16, 0.97], [LANDS + 21, 1]]

/** Ancho y alto de la nube en un fotograma (contando desde 1), respecto a su tamaño normal. */
export function cloudShape(frame: number): { width: number; height: number } {
  let height = 1
  for (let i = 1; i < BOUNCE.length; i++) {
    const [x0, y0] = BOUNCE[i - 1]
    const [x1, y1] = BOUNCE[i]
    if (frame >= x0) height = lerp(y0, y1, smoothstep(x0, x1, frame))
  }
  const melt = smoothstep(MELTS[0], MELTS[1], frame)
  const width = 1 + (1 - height) * 0.6
  return { width: lerp(width, 1.6, melt), height: lerp(height, 0.47, melt) }
}

/**
 * Lo que está pasando, contado en una frase fija al pie. Aquí se dice cuándo toca cada una;
 * que además tenga sitio (su fondo detrás y ningún rótulo encima) lo mide CookieScroll.
 */
export const CAPTIONS: { panel: string; from: number; to: number; text: string }[] = [
  { panel: 'naranja', from: -9, to: 34, text: 'Empieza con una galleta de mantequilla y pepitas de chocolate.' },
  { panel: 'chocolate', from: 64, to: 110, text: 'Encima va una onza entera: mitad chocolate negro, mitad con leche.' },
  { panel: 'chocolate', from: 128, to: 176, text: 'Con el calor se funde hasta que gotea.' },
  { panel: 'crema', from: 190, to: 278, text: 'Después, una nube de malvavisco. Al fundirse baja y se ensancha.' },
  { panel: 'caramelo', from: 328, to: 372, text: 'Luego, caramelo con un punto de sal.' },
  { panel: 'caramelo', from: 378, to: 999, text: 'Y otra galleta para cerrarla. Ahora te toca montar la tuya.' },
]
const FADE = 6
export const captionOpacity = (frame: number, { from, to }: { from: number; to: number }) => Math.min(smoothstep(from, from + FADE, frame), 1 - smoothstep(to - FADE, to, frame))

export type Panel = { id: string; from: number; color: string; ink: string; shadow: number }

/** Fondos que pasan por detrás. `from` es el fotograma en que cada uno llega a la galleta; `shadow`, la opacidad de la sombra sobre él. */
export const PANELS: Panel[] = [
  { id: 'naranja', from: 0, color: '#ff6b35', ink: '#2b1208', shadow: 0.7 },
  { id: 'chocolate', from: 56, color: '#3b1c12', ink: '#f5f1e8', shadow: 1 },
  { id: 'crema', from: 198, color: '#f5f1e8', ink: '#2b1208', shadow: 0.56 },
  { id: 'caramelo', from: 300, color: '#d98324', ink: '#2b1208', shadow: 0.78 },
]
