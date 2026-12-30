# Landing de bebidas ShopEat: diseño

Aprobado en el chat el 2026-12-29.

## Para qué
Demo de ShopEat que impresione y enseñe el pedido, sin cobros reales. Seis bebidas frías, modo oscuro, pantalla completa.

## Idea central
Un único número, `sabor` (0 a 1), decide líquido, fruta, vaso, ingredientes, nombre, precio y fondo. Lo escriben el scroll por las seis pantallas y el slider. Recorrerlo al revés deshace exactamente lo mismo.

## Decisiones
| Tema | Decisión |
|---|---|
| Imágenes | Dibujadas por código; las frutas se transforman de una en otra |
| Giro del vaso | `θ = asin(x / ancho(y))` por píxel, más el ángulo de arrastre. La etiqueta se repite cada media vuelta |
| Ola | `radio + A × (0.42 sin(3a+2.3t) + 0.24 sin(6a−3.1t) + perlin)`, A = 0.05 |
| Parallax | `x = (0.62 + 0.42z) × ancho × (1 − q)`. La capa frontal usa z = 0.886, que da justo un 60 % más de velocidad |
| Motion blur | Pase propio con buffer de velocidad (posición actual menos anterior) |
| Salpicadura | Una textura en grises; el brillo elige entre 3 tonos del sabor |
| Nombres | Los seis miden lo mismo: fuente variable en anchura y 9 intentos |
| Animación de UI | Framer Motion; sin GSAP |
| Precio | Depende de `sabor`, aunque hoy los seis valen 4,40 € |
| Pedido | Vuelo parabólico a la bolsa y aviso con la hora actual + 15 min |

## Secciones
Seis heros, menú de seis, "Lo que ves es lo que lleva", footer "Cada mes probamos otro".

## Enfoques considerados
1. **Todo por código (elegido):** ligero y con cambios continuos; no parece foto.
2. **Fotos recortadas:** más realista, pero exige imágenes que no hay y las frutas solo podrían fundirse.

## Límites
Sin pagos ni servidor. El rendimiento en un móvil real queda por medir.
