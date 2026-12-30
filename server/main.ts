/** Servidor de producción: la web compilada en dist/ y la API. `npm run build` y después `npm start`. */
import { createReadStream, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, normalize, resolve, sep } from 'node:path'
import { abrir } from './datos.ts'
import { crearApi } from './app.ts'

const RAIZ = resolve(import.meta.dirname, '..')
const WEB = join(RAIZ, 'dist')
const PUERTO = Number(process.env.PORT ?? 3000)
/** Solo este equipo, salvo que se pida otra cosa: HOST=0.0.0.0 abre la red local. */
const HOST = process.env.HOST ?? '127.0.0.1'
const TIPOS: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json',
  '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.ico': 'image/x-icon',
}

const datos = abrir(process.env.SHOPEAT_DATOS ?? join(RAIZ, 'datos'))
const api = crearApi(datos)

createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Referrer-Policy', 'same-origin')
  if (await api(req, res)) return
  let camino = '/'
  try {
    camino = decodeURIComponent(new URL(req.url ?? '/', 'http://local').pathname)
  } catch {}
  if (camino === '/admin' || camino === '/facturacion') return void res.writeHead(308, { Location: `${camino}/` }).end()
  const archivo = normalize(join(WEB, camino.endsWith('/') ? `${camino}index.html` : camino))
  const tamano = archivo.startsWith(WEB + sep) && !camino.includes('\0') ? statSync(archivo, { throwIfNoEntry: false }) : undefined
  if (!tamano?.isFile() || (req.method !== 'GET' && req.method !== 'HEAD')) return void res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Esta página no existe.')
  res.writeHead(200, {
    'Content-Type': TIPOS[extname(archivo)] ?? 'application/octet-stream',
    'Content-Length': tamano.size,
    'Cache-Control': camino.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : extname(archivo) === '.html' ? 'no-cache' : 'public, max-age=86400',
  })
  if (req.method === 'HEAD') return void res.end()
  createReadStream(archivo).pipe(res)
}).listen(PUERTO, HOST, () => {
  console.log(`ShopEat en http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PUERTO}`)
  if (!datos.uno('SELECT id FROM usuarios LIMIT 1')) console.log('Todavía no hay administrador. Créalo con: npm run crear-admin')
})
