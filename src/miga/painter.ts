import { FrameLoader, nearestLoaded } from './frames'
import manifest from './manifest.json'
import { stepPlayhead } from './playhead'
import type { Playhead } from './useScrollFrame'
import type { Panel } from './script'

const { galleta: FRAME, sombra: SHADOW } = manifest
const BASE = `${import.meta.env.BASE_URL}miga/`

/** Centro de la galleta dentro del fotograma, y ancho que ocupa en él. */
const COOKIE = { y: 660, width: 800 }
const KEEP = 20
const AHEAD = 6

export type Band = { panel: Panel; top: number; bottom: number }

/** Pide, descodifica y pinta fotogramas en un canvas 2D. */
export class CookiePainter {
  private ctx: CanvasRenderingContext2D
  private loader: FrameLoader<Blob>
  private bitmaps = new Map<number, ImageBitmap | null>()
  private shadow = new Image()
  private scale = 1
  private left = 0
  private top = 0
  private pixels = 1
  private folder: 'g' | 'm'
  private repaint: () => void

  constructor(private canvas: HTMLCanvasElement, repaint: () => void) {
    this.repaint = repaint
    this.ctx = canvas.getContext('2d')!
    this.resize()
    // El tamaño se elige una vez: cambiarlo a mitad obligaría a pedirlo todo otra vez.
    this.folder = innerWidth < 768 || this.scale * devicePixelRatio <= FRAME.escalas.m ? 'm' : 'g'
    this.loader = new FrameLoader({
      count: FRAME.total,
      parallel: 8,
      load: async (index) => {
        const response = await fetch(`${BASE}galleta/${this.folder}/${String(index + 1).padStart(4, '0')}.webp`)
        if (!response.ok) throw new Error(String(response.status))
        return response.blob()
      },
      onLoad: () => this.repaint(),
    })
    this.shadow.onload = () => this.repaint()
  }

  get progress() {
    return this.loader.loaded / FRAME.total
  }

  /** Ajusta el lienzo a la pantalla: la torre entera cabe siempre, y la galleta queda en el mismo punto. */
  resize() {
    const { clientWidth: width, clientHeight: height } = this.canvas
    const portrait = height > width * 1.1
    this.scale = Math.min((width * 0.9) / COOKIE.width, height / FRAME.alto)
    this.left = width / 2 - (FRAME.ancho / 2) * this.scale
    this.top = height * (portrait ? 0.56 : COOKIE.y / FRAME.alto) - COOKIE.y * this.scale
    // Más píxeles de los que trae la imagen no aportan nada.
    this.pixels = Math.min(devicePixelRatio, 2, Math.max(1, 1 / this.scale))
    this.canvas.width = Math.round(width * this.pixels)
    this.canvas.height = Math.round(height * this.pixels)
  }

  /** Empieza a cargar alrededor de un fotograma. */
  request(index: number) {
    if (!this.shadow.src) this.shadow.src = `${BASE}sombra.webp`
    this.loader.focus(index)
  }

  /** Pinta el fotograma pedido o el más cercano que haya. Devuelve false si todavía no hay ninguno. */
  paint(index: number, head: Playhead, bands: Band[]): boolean {
    this.request(Math.round(head.target))
    this.decodeAround(index, head)
    const ready = nearestLoaded((i) => Boolean(this.bitmaps.get(i)), index, FRAME.total)
    const { ctx, scale, left, top, pixels } = this
    ctx.setTransform(pixels, 0, 0, pixels, 0, 0)
    ctx.clearRect(0, 0, this.canvas.clientWidth, this.canvas.clientHeight)
    if (ready < 0) return false

    const width = FRAME.ancho * scale
    const height = FRAME.alto * scale
    if (this.shadow.complete && this.shadow.naturalWidth) {
      const { ancho, alto, columnas } = SHADOW
      const column = ready % columnas
      const row = Math.floor(ready / columnas)
      // Cada franja de fondo lleva su propia opacidad, aunque haya dos a la vista.
      for (const { panel, top: from, bottom: to } of bands) {
        ctx.save()
        ctx.beginPath()
        ctx.rect(0, from, this.canvas.clientWidth, to - from)
        ctx.clip()
        ctx.globalAlpha = panel.shadow
        ctx.drawImage(this.shadow, column * ancho + 0.5, row * alto + 0.5, ancho - 1, alto - 1, left, top, width, height)
        ctx.restore()
      }
    }
    const [x, y, w, h] = FRAME.recorte
    ctx.drawImage(this.bitmaps.get(ready)!, left + x * scale, top + y * scale, w * scale, h * scale)
    if (top > 0) {
      // En pantallas altas el fotograma no llega arriba: lo que cae entra fundido, sin borde recto.
      const fade = ctx.createLinearGradient(0, top, 0, top + 60)
      fade.addColorStop(0, '#000')
      fade.addColorStop(1, 'transparent')
      ctx.globalCompositeOperation = 'destination-out'
      ctx.fillStyle = fade
      ctx.fillRect(left, top, width, 60)
      ctx.globalCompositeOperation = 'source-over'
    }
    return true
  }

  /** Descodifica el fotograma actual y los que el cabezal va a enseñar enseguida; suelta los lejanos. */
  private decodeAround(index: number, head: Playhead) {
    const wanted = new Set<number>()
    const add = (i: number) => {
      const near = nearestLoaded(this.loader.has, i, FRAME.total)
      if (near >= 0) wanted.add(near)
    }
    add(index)
    let position = head.position
    for (let i = 0; i < AHEAD; i++) {
      position = stepPlayhead(position, head.target, 1 / 60)
      add(Math.round(position))
    }
    add(index + 1)
    add(index - 1)

    for (const i of wanted) {
      if (this.bitmaps.has(i)) continue
      this.bitmaps.set(i, null)
      void createImageBitmap(this.loader.get(i)!).then(
        (bitmap) => {
          this.bitmaps.set(i, bitmap)
          this.repaint()
        },
        () => this.bitmaps.delete(i),
      )
    }
    if (this.bitmaps.size <= KEEP * 2) return
    for (const [i, bitmap] of this.bitmaps) {
      if (!bitmap || Math.abs(i - index) <= KEEP || wanted.has(i)) continue
      bitmap.close()
      this.bitmaps.delete(i)
    }
  }

  destroy() {
    this.loader.stop()
    this.bitmaps.forEach((bitmap) => bitmap?.close())
    this.bitmaps.clear()
  }
}

