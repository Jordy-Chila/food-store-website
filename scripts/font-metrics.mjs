// Mide avances y márgenes laterales de los nombres en Anybody para elegir tamaño y rango.
import * as fontkit from 'fontkit'
const font = fontkit.openSync('node_modules/@fontsource-variable/anybody/files/anybody-latin-standard-normal.woff2')
console.log(font.variationAxes, 'upm', font.unitsPerEm, 'cap', font.capHeight, 'asc', font.ascent, 'desc', font.descent)
const words = ['MATCHA', 'CARAMELO', 'FRESA', 'MANGO', 'ARÁNDANO', 'CACAO', 'CADA MES', 'PROBAMOS', 'OTRO']
for (const wdth of [50, 75, 100, 125, 150]) {
  const inst = font.getVariation({ wght: 800, wdth })
  console.log(wdth, words.map((w) => {
    const run = inst.layout(w)
    const first = run.glyphs[0], last = run.glyphs.at(-1)
    const lsb = first.bbox.minX, rsb = last.advanceWidth - last.bbox.maxX
    return `${w} ${(run.advanceWidth / font.unitsPerEm).toFixed(3)} (${(lsb / font.unitsPerEm).toFixed(3)}/${(rsb / font.unitsPerEm).toFixed(3)})`
  }).join(' | '))
}
