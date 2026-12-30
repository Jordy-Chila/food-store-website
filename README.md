# ShopEat

La web de ShopEat (bebidas frías y MIGA, la sección de galletas), el panel del equipo y la facturación.

- **Bebidas:** un único parámetro, `sabor` (0 a 1), decide vaso, líquido, fruta, ingredientes, nombre, precio y colores.
- **MIGA:** 425 fotogramas renderizados en Blender que avanzan con el scroll, y un configurador de cajas de 6 con 48 combinaciones hechas de 24 imágenes.

```
npm install
npm run dev          # desarrollo, con el panel incluido
npm test             # lógica, permisos y facturas
npm run build        # producción, en dist/
npm run crear-admin  # crea un administrador desde la consola
npm start            # sirve dist/ y el panel en http://127.0.0.1:3000
```

Hace falta Node 24. No hay que instalar ninguna base de datos.

## Gestión

| Dirección | Para qué |
|---|---|
| `/admin/` | Productos, inventario, usuarios y datos de la factura |
| `/facturacion/` | Nueva factura, facturas emitidas y productos facturados |

Las dos piden iniciar sesión, y desde la web nadie puede crearse una cuenta. La primera, la de administrador, se crea en el equipo del servidor con `npm run crear-admin`. Las demás las da un administrador en «Usuarios».

| Rol | Puede |
|---|---|
| Administrador | Todo: productos, precios, fotos, inventario, usuarios, roles y facturas |
| Moderador | Cambiar la descripción y la foto de los productos |
| Empleado | Usar el inventario: contar, apuntar entradas y pérdidas |

A cualquiera se le puede marcar además «puede facturar». Anular facturas es solo del administrador.

- **Los datos están en `datos/`** (`shopeat.db` y `fotos/`). No va en git: haz copia de esa carpeta, con el servidor parado.
- **La facturación es de uso interno.** No firma ni envía nada a la autoridad fiscal. Antes de usarla como factura legal, consúltalo con quien lleve la contabilidad.
- Todo va en dólares. La moneda y su formato se deciden en un solo sitio: `dinero`, en `shared/factura.ts`.
- Los precios llevan el impuesto incluido. El porcentaje empieza en 0 y se pone en «Datos de la factura».
- Las facturas no se editan ni se borran, se anulan. Los productos se retiran.
- Una caja de 6 resta 6 galletas del inventario.
- `npm start` solo atiende a este equipo. Para abrirlo a la red, `HOST=0.0.0.0`; en internet, siempre detrás de HTTPS.
- Variables: `PORT`, `HOST` y `SHOPEAT_DATOS` (otra carpeta de datos).

## Dónde se cambia cada cosa

| Qué | Archivo |
|---|---|
| Precios, descripciones, fotos y productos nuevos | En `/admin/`. Sin servidor se usan los valores de `src/flavor/flavors.ts` y `src/catalogo.ts` |
| Recetas y colores de las bebidas | `src/flavor/flavors.ts` |
| Qué puede hacer cada rol | `shared/permisos.ts` |
| Rutas y reglas del servidor | `server/app.ts` |
| Tablas y productos iniciales | `server/datos.ts` |
| Pantallas del panel y de facturación | `src/gestion/` |
| Cómo se mezcla un sabor con el siguiente | `src/flavor/mix.ts` |
| Fórmulas de ola, parallax y vuelo | `src/lib/motion.ts` |
| Ajuste de los nombres al mismo ancho | `src/lib/fitWidth.ts`, `src/ui/FitText.tsx` |
| Vaso, líquido y etiqueta | `src/gl/shaders/cup.ts`, `src/gl/labelTexture.ts` |
| Frutas | `src/gl/fruitShapes.ts`, `src/gl/shaders/fruit.ts` |
| Desenfoque de movimiento | `src/gl/shaders/blur.ts` |
| Textura de la salpicadura | `scripts/bake-splash.mjs` (`npm run bake`) |

### MIGA

| Qué | Archivo |
|---|---|
| Masas, rellenos y tapas | `src/miga/cookies.ts` |
| Velocidad del cabezal | `src/miga/playhead.ts` |
| Hook que pasa de scroll a fotograma | `src/miga/useScrollFrame.ts` |
| Orden de carga y reintentos | `src/miga/frames.ts` |
| Fondos, sombras y frases del recorrido | `src/miga/script.ts` |
| Rótulos grandes | `src/miga/CookieScroll.tsx` |
| Configurador | `src/miga/BoxBuilder.tsx` |

## Volver a renderizar las galletas

Hace falta Blender 5.2 y Python con Pillow y numpy. Los PNG originales quedan en `renders/`, que no va en git: haz copia aparte.

```
powershell -File scripts/render-miga.ps1                                    # 425 fotogramas y sus sombras
blender -b --factory-startup -P blender/capas.py                            # las capas del configurador
npm run miga                                                                # los pasa a public/miga
```

- El guion (cuándo cae cada cosa, cámara, rebotes) está en `blender/guion.py`; las formas, en `blender/malla.py`; los materiales, en `blender/materiales.py`.
- Si cambias los tiempos, cambia también `src/miga/script.ts`.
- Para rehacer un fotograma, borra su PNG de `renders/` y repite el render: los que ya existen se saltan.
