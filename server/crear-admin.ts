/** Crea un administrador desde la consola: npm run crear-admin. La contraseña no se ve ni queda en el historial. */
import { join, resolve } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { Writable } from 'node:stream'
import { cifrar } from './claves.ts'
import { abrir } from './datos.ts'

let callado = false
const salida = new Writable({
  write(texto, _codificacion, listo) {
    if (!callado) process.stdout.write(texto)
    listo()
  },
})
const consola = createInterface({ input: process.stdin, output: salida, terminal: true })
const secreto = async (pregunta: string) => {
  process.stdout.write(pregunta)
  callado = true
  const valor = await consola.question('')
  callado = false
  process.stdout.write('\n')
  return valor
}
/** Repite la pregunta hasta que la respuesta vale, para no tener que empezar de nuevo. */
const hastaQueValga = async (leer: () => Promise<string>, pega: (valor: string) => string) => {
  for (;;) {
    const valor = await leer()
    const fallo = pega(valor)
    if (!fallo) return valor
    console.log(`  ${fallo}`)
  }
}

const datos = abrir(process.env.SHOPEAT_DATOS ?? join(resolve(import.meta.dirname, '..'), 'datos'))
let hecho = false
consola.on('close', () => {
  if (hecho) return
  console.log('\nCancelado: no se ha creado ninguna cuenta.')
  process.exit(1)
})

console.log('Cuenta de administrador de ShopEat\n')
const nombre = await hastaQueValga(
  async () => (await consola.question('Tu nombre: ')).trim(),
  (v) => (!v ? 'Falta el nombre.' : v.length > 60 ? 'Como mucho 60 caracteres.' : ''),
)
const usuario = await hastaQueValga(
  async () => (await consola.question('Usuario para entrar: ')).trim().toLowerCase(),
  (v) =>
    !/^[a-z0-9._-]{3,30}$/.test(v) ? 'El usuario lleva de 3 a 30 letras sin tilde, números, punto o guion.'
    : datos.uno('SELECT id FROM usuarios WHERE usuario = ?', v) ? `Ya hay alguien con el usuario «${v}». Elige otro.`
    : '',
)
console.log('La contraseña lleva al menos 10 caracteres. No se verá nada mientras la escribes: es normal.')
let clave = ''
await hastaQueValga(
  async () => {
    clave = await hastaQueValga(() => secreto('Contraseña: '), (v) => (v.length < 10 ? `Tiene ${v.length} caracteres y necesita al menos 10.` : v.length > 200 ? 'Como mucho 200 caracteres.' : ''))
    return secreto('Repítela: ')
  },
  (otra) => (otra === clave ? '' : 'Las dos contraseñas no son iguales. Escríbela otra vez.'),
)
hecho = true
consola.close()

datos.hacer("INSERT INTO usuarios (nombre, usuario, clave, rol, factura, creado) VALUES (?, ?, ?, 'administrador', 1, ?)", nombre, usuario, await cifrar(clave), new Date().toISOString())
console.log(`\nListo. Ya puedes iniciar sesión en /admin/ con el usuario «${usuario}».`)
datos.cerrar()
