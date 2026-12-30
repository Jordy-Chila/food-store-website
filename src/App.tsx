import { useEffect } from 'react'
import { FLAVORS, LAST } from './flavor/flavors'
import { cssRgb } from './flavor/mix'
import { jumpSabor, onSabor, setSabor, stepSabor } from './flavor/store'
import { Miga } from './miga/Miga'
import { Footer } from './ui/Footer'
import { Header } from './ui/Header'
import { Hero } from './ui/Hero'
import { Ingredients } from './ui/Ingredients'
import { Menu } from './ui/Menu'

const SCROLL_KEY = 'shopeat:scroll'

/** Dónde va el recorrido según el scroll. Fuera del hero devuelve null: ahí manda el slider de la receta. */
function saborFromScroll() {
  const track = document.getElementById('recorrido')!
  const screen = track.clientHeight / FLAVORS.length
  const position = (scrollY - track.offsetTop) / (screen * LAST)
  return position > 1 + 0.9 / LAST ? null : Math.min(1, position)
}

export function App() {
  useEffect(() => {
    // La página se pinta desde JavaScript, así que el navegador no siempre recupera el scroll al recargar.
    history.scrollRestoration = 'manual'
    const saved = Number(sessionStorage.getItem(SCROLL_KEY))
    if (saved && !location.hash) scrollTo(0, saved)
    const save = () => sessionStorage.setItem(SCROLL_KEY, String(scrollY))
    addEventListener('pagehide', save)
    jumpSabor(saborFromScroll() ?? 1)

    const style = document.documentElement.style
    const themeColor = document.querySelector('meta[name="theme-color"]')
    const stopColors = onSabor(({ colors }) => {
      style.setProperty('--bg', cssRgb(colors.bg))
      style.setProperty('--glow', cssRgb(colors.glow))
      style.setProperty('--word', cssRgb(colors.word))
      themeColor?.setAttribute('content', cssRgb(colors.bg))
    })

    // Al salir del hero el recorrido queda completo; a partir de ahí decide el slider de la receta.
    let inside = saborFromScroll() !== null
    const read = () => {
      const value = saborFromScroll()
      if (value !== null) setSabor(value)
      else if (inside) setSabor(1)
      inside = value !== null
    }
    addEventListener('scroll', read, { passive: true })
    addEventListener('resize', read)

    let frame = 0
    let last = performance.now()
    const tick = (now: number) => {
      stepSabor(Math.min(0.05, (now - last) / 1000))
      last = now
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(frame)
      stopColors()
      removeEventListener('scroll', read)
      removeEventListener('resize', read)
      removeEventListener('pagehide', save)
    }
  }, [])

  return (
    <>
      <Header />
      <main>
        <h1 className="sr-only">ShopEat, bebidas frías y galletas</h1>
        <Hero />
        <Menu />
        <Ingredients />
        <Miga />
      </main>
      <Footer />
    </>
  )
}
