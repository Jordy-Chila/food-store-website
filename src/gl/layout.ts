import { clamp } from '../lib/motion'

/** Medidas del hero. La escena y los textos leen lo mismo para que todo encaje. */
export function heroLayout(width: number, height: number) {
  const portrait = width < 768 && height > width
  const margin = portrait ? 14 : Math.max(24, width * 0.035)
  const wordWidth = width - margin * 2
  const wordEm = clamp((wordWidth * 0.675) / (height * 0.3), 3, 4.85)
  const fontSize = wordWidth / wordEm
  const wordTop = portrait ? 84 : Math.max(76, height * 0.105)
  const unit = portrait ? Math.min(height * 0.455, width * 1.05) : Math.min(height * 0.6, width * 0.5)
  const floor = portrait ? Math.max(262, height * 0.345) : Math.max(98, height * 0.14)
  return { portrait, margin, wordWidth, fontSize, wordTop, unit, cupY: -height / 2 + floor + unit / 2 }
}
