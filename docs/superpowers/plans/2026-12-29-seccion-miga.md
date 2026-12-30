# Sección MIGA: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Sección de galletas con scroll por fotogramas y configurador de cajas dentro de ShopEat.

**Architecture:** Scripts de Blender generan la geometría por fotograma y guardan PNG. Un script de Python los recorta y pasa a WebP con un manifiesto. En la web, un cabezal puro decide el fotograma, un cargador lo pide por prioridad y un canvas 2D lo pinta sobre los fondos que pasan por detrás.

**Tech Stack:** Blender 5.2.6 (Cycles), Python 3.12 con Pillow, React 18, GSAP, Tailwind 4, Vitest.

**Spec:** docs/superpowers/specs/2026-12-29-seccion-miga-design.md

## Global Constraints
- Los valores numéricos de la spec, literales, en `blender/guion.py` y `src/miga/`.
- 24 imágenes de galleta en el configurador, ni una más.
- No tocar el recorrido de las bebidas. Textos en español. Respeta `prefers-reduced-motion`.

## Review Focus
1. Scroll rápido con la red lenta: nunca un hueco en blanco; se pinta el fotograma cargado más cercano.
2. Recargar a mitad de la sección: aparece en su fotograma, sin recorrer los anteriores.
3. Un fotograma que falla (404 o sin red): se salta y se reintenta, sin parar la cola.
4. Añadir una séptima galleta o pulsar muy rápido: la caja nunca pasa de 6.
5. Quitar una galleta del medio: su hueco queda libre y lo ocupa la siguiente.

## Tareas
### 1. Lógica pura
**Files:** `src/miga/{playhead,frames,cookies,boxStore}.ts` y tests.
**Produces:** `playheadSpeed(distance)`, `stepPlayhead(position, target, dt)`, `loadOrder(count, around)`, `nearestLoaded(has, index, count)`, `class FrameLoader`, `MASAS`, `RELLENOS`, `TAPAS`, `layersOf(cookie): string[]`, `boxPrice(count)`, `placeCookie(slots, cookie)`, `removeCookie(slots, index)`.
- [ ] Tests: 60 fps de mínimo, `60 × (425/60)^1.4` en el salto máximo, llega sin pasarse; el orden cubre los 425 una vez y empieza por el cabezal; 48 combinaciones y 24 imágenes; 6 galletas = 23 €; los cinco casos del Review Focus que son lógica.

### 2. Render
**Files:** `blender/{guion,malla,materiales,escena,render}.py`, `scripts/miga-web.py`.
**Produces:** `renders/galleta/0001-0425.png`, `renders/sombra/`, `renders/capas/`, `public/miga/**`, `src/miga/manifest.json`.
- [ ] Probar 6 fotogramas clave, medir tiempo, y entonces lanzar los 425.

### 3. Sección con scroll
**Files:** `src/miga/{useScrollFrame.ts,CookieScroll.tsx}`; Modify: `src/App.tsx`, `src/ui/Header.tsx`, `src/index.css`.

### 4. Configurador y bolsa
**Files:** `src/miga/BoxBuilder.tsx`; Modify: `src/cart/store.ts`, `src/ui/Header.tsx`.

### 5. Verificación
- [ ] Escritorio y 375×812, red lenta, recarga a mitad, consola, coste por fotograma, tests y build.
