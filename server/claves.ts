import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'

const COSTE = { N: 2 ** 16, r: 8, p: 1, maxmem: 2 ** 27 }
const derivar = (clave: string, sal: Buffer) =>
  new Promise<Buffer>((bien, mal) => scrypt(clave.normalize('NFKC'), sal, 32, COSTE, (error, hecha) => (error ? mal(error) : bien(hecha))))

export async function cifrar(clave: string) {
  const sal = randomBytes(16)
  return `${sal.toString('hex')}:${(await derivar(clave, sal)).toString('hex')}`
}

// Con un usuario que no existe se hace el mismo trabajo, para que el tiempo no delate qué nombres hay.
const SENUELO = `${'0'.repeat(32)}:${'0'.repeat(64)}`

export async function coincide(clave: string, guardada: string | undefined) {
  const [sal, esperada] = (guardada ?? SENUELO).split(':').map((parte) => Buffer.from(parte, 'hex'))
  return timingSafeEqual(await derivar(clave, sal), esperada) && guardada !== undefined
}

export const nuevoTestigo = () => randomBytes(32).toString('base64url')
/** En la base solo se guarda la huella: quien la robe no puede entrar con ella. */
export const huella = (testigo: string) => createHash('sha256').update(testigo).digest('hex')
