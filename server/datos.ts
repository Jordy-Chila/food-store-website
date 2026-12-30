import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync, type SQLInputValue } from 'node:sqlite'

const ESQUEMA = `
CREATE TABLE IF NOT EXISTS usuarios (
  id INTEGER PRIMARY KEY, nombre TEXT NOT NULL, usuario TEXT NOT NULL UNIQUE COLLATE NOCASE, clave TEXT NOT NULL,
  rol TEXT NOT NULL CHECK (rol IN ('administrador','moderador','empleado')),
  factura INTEGER NOT NULL DEFAULT 0, activo INTEGER NOT NULL DEFAULT 1, creado TEXT NOT NULL) STRICT;
CREATE TABLE IF NOT EXISTS sesiones (
  huella TEXT PRIMARY KEY, usuario_id INTEGER NOT NULL REFERENCES usuarios(id), expira INTEGER NOT NULL) STRICT;
CREATE TABLE IF NOT EXISTS productos (
  id INTEGER PRIMARY KEY, clave TEXT UNIQUE, nombre TEXT NOT NULL, descripcion TEXT NOT NULL DEFAULT '',
  categoria TEXT NOT NULL CHECK (categoria IN ('bebida','galleta','pasteleria','otro')),
  precio INTEGER NOT NULL CHECK (precio >= 0), foto TEXT, existencias INTEGER CHECK (existencias >= 0),
  minimo INTEGER NOT NULL DEFAULT 5, visible INTEGER NOT NULL DEFAULT 1, activo INTEGER NOT NULL DEFAULT 1,
  sale_de INTEGER REFERENCES productos(id), sale_unidades INTEGER) STRICT;
CREATE TABLE IF NOT EXISTS facturas (
  id INTEGER PRIMARY KEY, numero INTEGER NOT NULL UNIQUE, envio TEXT NOT NULL UNIQUE, fecha TEXT NOT NULL,
  usuario_id INTEGER NOT NULL REFERENCES usuarios(id), cliente TEXT NOT NULL, documento TEXT NOT NULL,
  pago TEXT NOT NULL, impuesto REAL NOT NULL, total INTEGER NOT NULL,
  anulada TEXT, anulada_por INTEGER REFERENCES usuarios(id), motivo TEXT NOT NULL DEFAULT '') STRICT;
CREATE TABLE IF NOT EXISTS lineas (
  id INTEGER PRIMARY KEY, factura_id INTEGER NOT NULL REFERENCES facturas(id), producto_id INTEGER NOT NULL REFERENCES productos(id),
  nombre TEXT NOT NULL, cantidad INTEGER NOT NULL CHECK (cantidad > 0), precio INTEGER NOT NULL) STRICT;
CREATE TABLE IF NOT EXISTS movimientos (
  id INTEGER PRIMARY KEY, producto_id INTEGER NOT NULL REFERENCES productos(id), usuario_id INTEGER NOT NULL REFERENCES usuarios(id),
  factura_id INTEGER REFERENCES facturas(id), tipo TEXT NOT NULL CHECK (tipo IN ('entrada','salida','conteo','venta','anulacion')),
  cambio INTEGER NOT NULL, queda INTEGER NOT NULL, nota TEXT NOT NULL DEFAULT '', fecha TEXT NOT NULL) STRICT;
CREATE TABLE IF NOT EXISTS ajustes (clave TEXT PRIMARY KEY, valor TEXT NOT NULL) STRICT;
CREATE INDEX IF NOT EXISTS por_fecha ON facturas(fecha);
CREATE INDEX IF NOT EXISTS por_factura ON lineas(factura_id);
CREATE INDEX IF NOT EXISTS por_producto ON movimientos(producto_id);
`

/** Lo que ya se vende en la web. Las existencias quedan sin contar: aquí no se inventa ninguna cifra. */
const INICIALES: [clave: string, nombre: string, categoria: string, precio: number, descripcion: string][] = [
  ['matcha', 'Matcha', 'bebida', 440, 'Té matcha batido al momento sobre leche de avena, con el hielo hasta arriba.'],
  ['caramelo', 'Caramelo', 'bebida', 440, 'Café solo, leche fría y caramelo salado que baja despacio por el vaso.'],
  ['fresa', 'Fresa', 'bebida', 440, 'Fresa triturada en el fondo y leche fresca encima. Remuévela o déjala a capas.'],
  ['mango', 'Mango-Maracuyá', 'bebida', 440, 'Mango maduro triturado con pulpa de maracuyá, semillas incluidas.'],
  ['arandano', 'Arándano-Lavanda', 'bebida', 440, 'Arándano triturado, infusión fría de lavanda y un toque de leche de avena.'],
  ['cacao', 'Cacao', 'bebida', 440, 'Cacao puro fundido en leche fría, con nata líquida flotando arriba.'],
  ['galleta', 'Galleta MIGA', 'galleta', 400, 'Una galleta con la masa, el relleno y la tapa que elijas.'],
  ['caja', 'Caja de 6 galletas', 'galleta', 2300, 'Seis galletas MIGA montadas a tu gusto.'],
]

export type Datos = ReturnType<typeof abrir>

/** `carpeta` guarda la base y las fotos. Con ':memory:' todo vive en memoria, para las pruebas. */
export function abrir(carpeta: string) {
  const memoria = carpeta === ':memory:'
  if (!memoria) mkdirSync(join(carpeta, 'fotos'), { recursive: true })
  const db = new DatabaseSync(memoria ? ':memory:' : join(carpeta, 'shopeat.db'))
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;')
  db.exec(ESQUEMA)

  const uno = <T>(sql: string, ...datos: SQLInputValue[]) => db.prepare(sql).get(...datos) as T | undefined
  const todos = <T>(sql: string, ...datos: SQLInputValue[]) => db.prepare(sql).all(...datos) as T[]
  const hacer = (sql: string, ...datos: SQLInputValue[]) => db.prepare(sql).run(...datos)
  /** O se hace todo o no se hace nada. */
  const junto = <T>(trabajo: () => T): T => {
    db.exec('BEGIN IMMEDIATE')
    try {
      const resultado = trabajo()
      db.exec('COMMIT')
      return resultado
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }

  junto(() => {
    if (uno('SELECT id FROM productos LIMIT 1')) return
    for (const [clave, nombre, categoria, precio, descripcion] of INICIALES)
      hacer('INSERT INTO productos (clave, nombre, categoria, precio, descripcion) VALUES (?, ?, ?, ?, ?)', clave, nombre, categoria, precio, descripcion)
    hacer("UPDATE productos SET sale_de = (SELECT id FROM productos WHERE clave = 'galleta'), sale_unidades = 6 WHERE clave = 'caja'")
  })

  return { uno, todos, hacer, junto, fotos: memoria ? null : join(carpeta, 'fotos'), cerrar: () => db.close() }
}
