import { layersOf, type Cookie } from './cookies'

export const layerUrl = (name: string) => `${import.meta.env.BASE_URL}miga/capas/${name}.webp`

/** Una galleta: dos o tres capas de la misma cámara, una encima de otra. */
export function CookieImage({ cookie, className = '' }: { cookie: Cookie; className?: string }) {
  return (
    <span className={`relative block aspect-square ${className}`} aria-hidden>
      {layersOf(cookie).map((name) => (
        <img key={name} data-capa={name} src={layerUrl(name)} alt="" loading="lazy" decoding="async" draggable={false} className="absolute inset-0 size-full max-w-none" />
      ))}
    </span>
  )
}
