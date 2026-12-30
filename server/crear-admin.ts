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

const datos = abrir(process.env.SHOPEAT_DATOS ?? join(resolve(import.meta.dirname, '..'), 'datos'))
const nombre = (await consola.question('Nombre: ')).trim()
const usuario = (await consola.question('Usuario para entrar: ')).trim().toLowerCase()
const clave = await secreto('Contraseña (mínimo 10 caracteres): ')
const otra = await secreto('Repítela: ')
consola.close()

const pega =
  !nombre ? 'Falta el nombre.'
  : !/^[a-z0-9._-]{3,30}$/.test(usuario) ? 'El usuario lleva de 3 a 30 letras sin tilde, números, punto o guion.'
  : clave.length < 10 ? 'La contraseña necesita al menos 10 caracteres.'
  : clave !== otra ? 'Las contraseñas no coinciden.'
  : datos.uno('SELECT id FROM usuarios WHERE usuario = ?', usuario) ? `Ya hay alguien con el usuario «${usuario}».`
  : ''
if (pega) console.error(pega)
else {
  datos.hacer("INSERT INTO usuarios (nombre, usuario, clave, rol, factura, creado) VALUES (?, ?, ?, 'administrador', 1, ?)", nombre, usuario, await cifrar(clave), new Date().toISOString())
  console.log(`Listo. Entra en /admin/ con el usuario «${usuario}».`)
}
datos.cerrar()
process.exitCode = pega ? 1 : 0
