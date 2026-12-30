# Landing sabor: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Landing 3D de seis bebidas gobernada por un único parámetro `sabor`.

**Architecture:** Un almacén mutable guarda `sabor` y lo suaviza cada fotograma. Funciones puras lo convierten en colores, capas, textos y posiciones. Un solo canvas de react-three-fiber dibuja vaso, frutas y salpicadura con shaders propios y un pase de desenfoque; los vasos del menú son copias 2D de ese mismo render.

**Tech Stack:** React 18, three 0.174, @react-three/fiber 8, GLSL 3, Tailwind 4, Framer Motion, Vite, Vitest.

**Spec:** docs/superpowers/specs/2026-12-29-landing-sabor-design.md

## Global Constraints
- React 18 y por tanto fiber 8. Sin GSAP ni librerías de postproceso.
- Fórmulas literales: `asin(x / ancho(y))`; `0.42 sin(3a+2.3t) + 0.24 sin(6a−3.1t) + noise`, A = 0.05; `(0.62 + 0.42z) × ancho × (1 − q)`.
- Ajuste tipográfico en 9 intentos como máximo.
- Precio 4,40 €. Textos en español.
- Respeta `prefers-reduced-motion`. Lo visual depende solo de `sabor`, el tiempo y el arrastre.

## Review Focus
1. Recargar a mitad de página: `sabor` arranca en la posición del scroll, no en 0.
2. Girar el móvil o cambiar el tamaño: nombres y vaso se reajustan.
3. Añadir varias veces seguidas: cada clic cuenta y tiene su vuelo.
4. Sin WebGL: textos, menú y pedido siguen funcionando.
5. Pedir a las 23:50: la recogida sale a las 00:05.

## Tareas
### 1. Base y lógica pura
**Files:** `src/flavor/{flavors,mix,store}.ts`, `src/lib/{motion,fitWidth,pickup}.ts`, tests junto a cada uno.
**Produces:** `stateAt(s): FlavorState`, `parallaxX(z, ancho, q)`, `wave(a, t, noise)`, `flightAt(from, to, t)`, `fitWidth(measure, target, min, max)`, `pickupTime(now)`.
- [ ] Tests: extremos exactos, continuidad, ida y vuelta idéntica, ratio frontal/fondo 1,6, máximo 9 intentos, 23:50 → 00:05.
- [ ] Implementar hasta `npx vitest run` en verde.

### 2. Texturas
**Files:** `scripts/bake-splash.mjs` → `src/assets/salpicadura.png`; `src/gl/labelTexture.ts`; `src/gl/fruitShapes.ts`.
- [ ] Salpicadura en gris + alfa; etiqueta en un canvas; doce formas de fruta en una textura de datos.

### 3. Escena
**Files:** `src/gl/{Stage,Cup,Fruits,Splash,Pipeline}.tsx`, `src/gl/shaders/*.ts`.
- [ ] Vaso, líquido, frutas, salpicadura, velocidad y desenfoque. Comprobar en navegador cada sabor y los puntos intermedios.

### 4. Página
**Files:** `src/ui/{Header,Hero,Slider,Menu,Ingredients,Footer,Toast,Bag}.tsx`, `src/App.tsx`.
- [ ] Secciones, bolsa, vuelo y aviso.

### 5. Verificación
- [ ] Escritorio y 375×812, consola limpia, anchos de nombres medidos, tiempos de fotograma medidos, `npm run build`.
