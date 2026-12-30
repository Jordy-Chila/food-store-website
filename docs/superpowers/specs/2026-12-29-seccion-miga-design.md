# Sección MIGA (pastelería y galletas): diseño

Aprobado en el chat el 2026-12-29.

## Para qué
Añadir a la landing de ShopEat una sección de galletas que se monta con el scroll y deja armar una caja de 6. Va entre la receta de las bebidas y el pie, con enlace en la cabecera y la misma bolsa. Sin cobros reales.

## Enfoques considerados
1. **Secuencia renderizada en Blender (elegido):** 425 fotogramas con fondo transparente. Se ve como una foto; pesa más y hay que cargarla bajo demanda.
2. **Galleta dibujada por código, como los vasos:** ligera, pero menos realista y sin la secuencia PNG que se pide.

## Decisiones
| Tema | Decisión |
|---|---|
| Secuencia | 425 PNG de 1920×1080 a 30 fps, `0001` a `0425`, en `renders/galleta/`. La web usa copias WebP recortadas, en dos tamaños |
| Cámara | 90°, 39°, 33°, 27° y 22°. Cada cambio dura 1,2 s (36 fotogramas) con la curva `power2.out`, dentro del render |
| Nube | Cae en 17 fotogramas, `altura = 4.6 × (1 − t^1.9)`; se aplasta un 27 % y rebota un 8 %. Derretida: 47 % de alto y 160 % de ancho |
| Chocolate | Una sola malla de onza a charco; 9 chorretones con 0,15 s de retraso entre uno y otro; `melt` de 0 a 1 mezcla los dos acabados |
| Sombra | Secuencia aparte. Cada fondo le da su opacidad: crema 56 %, caramelo 78 %, chocolate 100 %. Si dos fondos se ven a la vez, cada franja lleva la suya |
| Cabezal | `velocidad = 60 × máx(1, (distancia / 60)^1.4)`, con distancia en fotogramas y velocidad en fotogramas por segundo |
| Carga | Un archivo por fotograma, primero los cercanos al cabezal y luego uno de cada 16, 8, 4, 2 y 1. Si falta uno, se pinta el más cercano que haya |
| Configurador | 4 masas × 4 rellenos × 3 tapas = 48. Imágenes: 4 bases + 8 tapas (entera y media) + 12 rellenos (uno por tapa) = 24. Cámara ortográfica única |
| Caja | 3 × 2. Cada galleta cae girada al azar entre −15° y 15° |
| Precio | 4 € por galleta; la caja completa, 23 € (propuesta, sin confirmar) |
| Colores | #FF6B35, #FFFFFF, #F5F1E8, más chocolate y caramelo para los fondos y el texto |
| Letra | Anybody, la misma de la página, al máximo de peso |
| Animación | GSAP para la caja y el configurador; Framer Motion sigue en la cabecera |

## Secciones
Naranja «Hecha para derretirse», chocolate «Una onza entera, combinada con otra», crema «Nube», caramelo «Caramelo», y «Monta tu caja».

## Límites
Masas, rellenos y precios son propuestas. Sin pagos ni servidor.
