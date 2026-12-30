import { FitText } from './FitText'

const nextMonth = () => {
  const now = new Date()
  return new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long' }).format(new Date(now.getFullYear(), now.getMonth() + 1, 1))
}

export function Footer() {
  return (
    <footer data-fondo="#2b1208" data-tinta="#fff" className="relative bg-tinta px-5 pb-8 pt-16 text-crema sm:px-[3.5vw] sm:pb-10 sm:pt-24">
      <h2 aria-label="Cada mes, una bebida nueva">
        <span className="hidden sm:block" aria-hidden>
          <FitText text="Cada mes," em={6.4} />
          <FitText text="una bebida nueva" em={9.6} />
        </span>
        <span className="sm:hidden" aria-hidden>
          <FitText text="Cada mes," em={6} />
          <FitText text="una bebida" em={6.6} />
          <FitText text="nueva" em={3.9} />
        </span>
      </h2>
      <p className="mt-8 text-lg font-semibold">La próxima llega el {nextMonth()}.</p>
      <nav aria-label="Pie de página" className="mt-10 flex flex-wrap gap-x-8 gap-y-1 border-t border-white/20 pt-5 text-lg font-semibold">
        {[['Bebidas', '#menu'], ['Galletas', '#galletas'], ['Volver arriba', '#recorrido']].map(([name, href]) => (
          <a key={href} href={href} className="py-2">
            {name}
          </a>
        ))}
        <a href="/admin/" className="py-2 opacity-75 sm:ml-auto">
          Acceso del equipo
        </a>
      </nav>
    </footer>
  )
}
