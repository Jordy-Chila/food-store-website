import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { puede } from '../../shared/permisos'
import { Facturado, Facturas, NuevaFactura } from './Facturar'
import './gestion.css'
import { Puerta } from './Puerta'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Puerta
      sistema="Facturación"
      secciones={(usuario) =>
        puede(usuario, 'facturar')
          ? [
              { id: 'nueva', nombre: 'Nueva factura', pantalla: <NuevaFactura usuario={usuario} /> },
              { id: 'facturas', nombre: 'Facturas', pantalla: <Facturas usuario={usuario} /> },
              { id: 'productos', nombre: 'Productos facturados', pantalla: <Facturado /> },
            ]
          : []
      }
      otro={() => ({ nombre: 'Ir a administración', camino: '/admin/' })}
    />
  </StrictMode>,
)
