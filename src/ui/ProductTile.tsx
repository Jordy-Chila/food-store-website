import type { Extra } from '../catalogo'
import { addExtra } from '../cart/store'
import { formatPrice } from '../lib/pickup'

/** Un producto añadido desde el panel: foto, nombre, descripción y precio. */
export function ProductTile({ item, className = '', button }: { item: Extra; className?: string; button: string }) {
  return (
    <li className={`flex flex-col ${className}`}>
      {item.photo ? (
        <img src={item.photo} alt="" loading="lazy" className="aspect-[5/4] w-full rounded-[22px] object-cover" />
      ) : (
        <span aria-hidden className="grid aspect-[5/4] w-full place-items-center rounded-[22px] bg-current/10 text-7xl font-black" style={{ fontVariationSettings: "'wdth' 150" }}>
          {item.name[0]?.toUpperCase()}
        </span>
      )}
      <h3 className="mt-4 text-2xl leading-tight font-extrabold sm:text-3xl">{item.name}</h3>
      {item.description && <p className="mt-1.5 text-base text-pretty sm:text-lg">{item.description}</p>}
      <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-2 pt-4">
        <span className="text-2xl font-extrabold tabular-nums sm:text-3xl">{formatPrice(item.price)}</span>
        <button type="button" className={`${button} max-sm:w-full`} disabled={!item.available} aria-label={item.available ? `Añadir ${item.name} a la bolsa` : `${item.name}, agotado`} onClick={() => addExtra(item)}>
          {item.available ? 'Añadir' : 'Agotado'}
        </button>
      </div>
    </li>
  )
}
