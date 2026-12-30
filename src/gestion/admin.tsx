import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { puede } from '../../shared/permisos'
import './gestion.css'
import { Inventario } from './Inventario'
import { Productos } from './Productos'
import { Puerta } from './Puerta'
import { Ajustes, Usuarios } from './Usuarios'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Puerta
      sistema="Administración"
      secciones={(usuario) => [
        ...(puede(usuario, 'contenido') ? [{ id: 'productos', nombre: 'Productos', pantalla: <Productos usuario={usuario} /> }] : []),
        ...(puede(usuario, 'inventario') ? [{ id: 'inventario', nombre: 'Inventario', pantalla: <Inventario /> }] : []),
        ...(puede(usuario, 'usuarios') ? [{ id: 'usuarios', nombre: 'Usuarios', pantalla: <Usuarios usuario={usuario} /> }] : []),
        ...(puede(usuario, 'ajustes') ? [{ id: 'ajustes', nombre: 'Datos de la factura', pantalla: <Ajustes /> }] : []),
      ]}
      otro={(usuario) => (puede(usuario, 'facturar') ? { nombre: 'Ir a facturación', camino: '/facturacion/' } : null)}
    />
  </StrictMode>,
)
