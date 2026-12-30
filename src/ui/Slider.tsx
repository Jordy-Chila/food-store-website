import { useEffect, useRef } from 'react'
import { FLAVORS, LAST } from '../flavor/flavors'
import { onSabor, useActive } from '../flavor/store'
import { saborOf } from './order'

const TRACK = `linear-gradient(90deg, ${FLAVORS.map((f, i) => `${f.colors.word} ${(i / LAST) * 100}%`).join(', ')})`

/** El control del parámetro. `onChange` recibe un valor de 0 a 1. */
export function Slider({ onChange, label }: { onChange: (value: number, smooth: boolean) => void; label: string }) {
  const input = useRef<HTMLInputElement>(null)
  const active = useActive()

  useEffect(
    () =>
      onSabor((state) => {
        const el = input.current!
        if (!el.matches(':active')) el.value = String(state.s)
      }),
    [],
  )

  const step = (event: React.KeyboardEvent) => {
    const move = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[event.key]
    if (!move) return
    event.preventDefault()
    onChange(saborOf(Math.min(LAST, Math.max(0, active + move))), true)
  }

  return (
    <div className="w-full">
      <input
        ref={input}
        className="sabor block"
        style={{ '--pista': TRACK } as React.CSSProperties}
        type="range"
        min={0}
        max={1}
        step={0.0005}
        defaultValue={0}
        aria-label={label}
        aria-valuetext={FLAVORS[active].fullName}
        onKeyDown={step}
        onChange={(event) => onChange(event.currentTarget.valueAsNumber, false)}
      />
      <div className="relative mx-[17px] h-6 max-sm:hidden" aria-hidden>
        {FLAVORS.map((item, i) => (
          <button
            key={item.id}
            type="button"
            tabIndex={-1}
            onClick={() => onChange(saborOf(i), true)}
            className="absolute -translate-x-1/2 cursor-pointer px-1 text-sm transition-opacity"
            style={{ left: `${(i / LAST) * 100}%`, opacity: i === active ? 1 : 0.62, fontWeight: i === active ? 750 : 450 }}
          >
            {item.name}
          </button>
        ))}
      </div>
    </div>
  )
}
