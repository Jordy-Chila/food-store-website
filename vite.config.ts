/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { join } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import { crearApi } from './server/app.ts'
import { abrir } from './server/datos.ts'

/** La misma API de producción, dentro de `npm run dev`. Solo aquí se puede crear el primer administrador desde el navegador. */
function api(): Plugin {
  const montar = (server: { middlewares: { use: (paso: (req: IncomingMessage, res: ServerResponse, sigue: (error?: unknown) => void) => void) => void } }) => {
    const atender = crearApi(abrir(process.env.SHOPEAT_DATOS ?? join(import.meta.dirname, 'datos')), { primerUsoWeb: true })
    server.middlewares.use((req, res, sigue) => {
      const camino = req.url?.split('?')[0]
      if (camino === '/admin' || camino === '/facturacion') return void res.writeHead(302, { Location: `${camino}/` }).end()
      atender(req, res).then((hecho) => hecho || sigue(), sigue)
    })
  }
  return { name: 'shopeat-api', configureServer: montar, configurePreviewServer: montar }
}

export default defineConfig({
  appType: 'mpa',
  // Las pruebas usan su propia base de datos en memoria: no deben tocar la de verdad.
  plugins: [react(), tailwindcss(), ...(process.env.VITEST ? [] : [api()])],
  server: { watch: { ignored: ['**/datos/**', '**/renders/**'] } },
  build: { rollupOptions: { input: ['index.html', 'admin/index.html', 'facturacion/index.html'] } },
  test: { environment: 'node' },
})
