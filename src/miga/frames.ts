const NEAR = 12
const STRIDES = [16, 8, 4, 2, 1]
const MAX_TRIES = 3

/** Primero los vecinos del cabezal; después uno de cada 16, 8, 4, 2 y 1, para que siempre haya algo cerca. */
export function loadOrder(count: number, around: number): number[] {
  const seen = new Uint8Array(count)
  const order: number[] = []
  const add = (i: number) => {
    if (i < 0 || i >= count || seen[i]) return
    seen[i] = 1
    order.push(i)
  }
  add(around)
  for (let d = 1; d <= NEAR; d++) {
    add(around + d)
    add(around - d)
  }
  for (const stride of STRIDES) {
    const base = Math.round(around / stride) * stride
    for (let d = 0; d <= count; d += stride) {
      add(base + d)
      add(base - d)
    }
  }
  return order
}

/** Índice disponible más cercano a `index`, o −1 si no hay ninguno. */
export function nearestLoaded(has: (index: number) => boolean, index: number, count: number): number {
  for (let d = 0; d < count; d++) {
    if (index - d >= 0 && has(index - d)) return index - d
    if (index + d < count && has(index + d)) return index + d
  }
  return -1
}

type Options<T> = {
  count: number
  parallel: number
  load: (index: number) => Promise<T>
  onLoad?: (index: number) => void
}

/** Pide cada fotograma por separado, con la cola siempre ordenada según dónde está el cabezal. */
export class FrameLoader<T> {
  loaded = 0
  private items: (T | undefined)[]
  private tries: Uint8Array
  private busy = new Set<number>()
  private queue: number[] = []
  private center = -1
  private stopped = false

  constructor(private options: Options<T>) {
    this.items = new Array(options.count)
    this.tries = new Uint8Array(options.count)
  }

  get(index: number) {
    return this.items[index]
  }

  has = (index: number) => this.items[index] !== undefined

  /** Reordena lo pendiente alrededor de un fotograma. */
  focus(index: number) {
    if (this.stopped || Math.abs(index - this.center) < (this.center < 0 ? 0 : 4)) return
    this.center = index
    this.queue = loadOrder(this.options.count, index).filter((i) => this.pending(i))
    this.pump()
  }

  stop() {
    this.stopped = true
    this.queue = []
  }

  private pending = (i: number) => !this.has(i) && !this.busy.has(i) && this.tries[i] < MAX_TRIES

  private pump() {
    while (this.busy.size < this.options.parallel && this.queue.length) {
      const index = this.queue.shift()!
      if (this.pending(index)) void this.fetch(index)
    }
  }

  private async fetch(index: number) {
    this.busy.add(index)
    this.tries[index]++
    try {
      this.items[index] = await this.options.load(index)
      this.loaded++
      this.options.onLoad?.(index)
    } catch {
      // Sin red o 404: vuelve al final de la cola y el resto sigue.
      if (this.tries[index] < MAX_TRIES) this.queue.push(index)
    }
    this.busy.delete(index)
    if (!this.stopped) this.pump()
  }
}
