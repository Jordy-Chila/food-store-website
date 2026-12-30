"""Pasa los PNG de `renders/` a lo que carga la web: WebP recortados, un atlas de sombras, 24 capas y un manifiesto.

Uso: python scripts/miga-web.py [--origen renders] [--parte galleta,sombra,capas]
"""
import argparse
import json
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops, ImageFilter

RAIZ = Path(__file__).resolve().parent.parent
SALIDA = RAIZ / 'public' / 'miga'
MANIFIESTO = RAIZ / 'src' / 'miga' / 'manifest.json'
TOTAL = 425
TAMANOS = {'g': 1.0, 'm': 2 / 3}
SOMBRA = (144, 81)
COLUMNAS, FILAS = 25, 17
CAPA = 900
TINTE = (46, 18, 6)
# Sobre la masa, una sombra casi negra se ve gris; esta es más cálida.
TINTE_RELLENO = (92, 30, 0)


def orilla(v, margen):
    return np.clip(np.minimum(v, 1 - v) / margen, 0, 1)


def suave(t):
    return t * t * (3 - 2 * t)


def limites(ruta):
    a = np.asarray(Image.open(ruta).getchannel('A')) > 6
    y, x = np.flatnonzero(a.any(1)), np.flatnonzero(a.any(0))
    return (x[0], y[0], x[-1] + 1, y[-1] + 1) if len(x) else None


def convertir(tarea):
    ruta, n, caja = tarea
    im = Image.open(ruta).convert('RGBA').crop(caja)
    pesos = []
    for nombre, escala in TAMANOS.items():
        t = im if escala == 1 else im.resize((round(im.width * escala), round(im.height * escala)), Image.LANCZOS)
        destino = SALIDA / 'galleta' / nombre / f'{n:04d}.webp'
        t.save(destino, quality=80, alpha_quality=80, method=5)
        pesos.append(destino.stat().st_size)
    return pesos


def galleta(origen, datos):
    rutas = [origen / 'galleta' / f'{i:04d}.png' for i in range(1, TOTAL + 1)]
    faltan = [r.name for r in rutas if not r.exists()]
    if faltan:
        raise SystemExit(f'Faltan {len(faltan)} fotogramas, por ejemplo {faltan[0]}')
    for nombre in TAMANOS:
        (SALIDA / 'galleta' / nombre).mkdir(parents=True, exist_ok=True)
    with ProcessPoolExecutor(12) as grupo:
        cajas = np.array([c for c in grupo.map(limites, rutas, chunksize=8) if c])
        ancho, alto = Image.open(rutas[0]).size
        # Recorte común, en múltiplos de 6 para que los dos tamaños caigan en píxeles enteros.
        x0, y0 = (max(0, int(v) - 6) // 6 * 6 for v in cajas[:, :2].min(0))
        x1, y1 = (min(m, -(-(int(v) + 6) // 6) * 6) for v, m in zip(cajas[:, 2:].max(0), (ancho, alto)))
        pesos = np.array(list(grupo.map(convertir, [(r, i + 1, (x0, y0, x1, y1)) for i, r in enumerate(rutas)], chunksize=8)))
    datos['galleta'] = {'total': TOTAL, 'ancho': ancho, 'alto': alto, 'recorte': [x0, y0, x1 - x0, y1 - y0], 'escalas': {k: round(v, 5) for k, v in TAMANOS.items()}}
    print(f'galleta: recorte {x1 - x0}×{y1 - y0}; ' + ', '.join(f'{k}: {pesos[:, i].sum() / 1e6:.1f} MB en total, {pesos[:, i].mean() / 1e3:.0f} KB de media' for i, k in enumerate(TAMANOS)))


def sombra(origen, datos):
    w, h = SOMBRA
    x, y = np.linspace(0, 1, w), np.linspace(0, 1, h)
    # La sombra se apaga antes de llegar al borde del fotograma, para que en pantallas altas no se vea un corte.
    fundido = suave(orilla(x, 0.14))[None, :] * suave(orilla(y, 0.20))[:, None]
    atlas = np.zeros((FILAS * h, COLUMNAS * w), np.uint8)
    for i in range(TOTAL):
        a = Image.open(origen / 'sombra' / f'{i + 1:04d}.png').getchannel('A').resize(SOMBRA, Image.BOX)
        f, c = divmod(i, COLUMNAS)
        atlas[f * h:(f + 1) * h, c * w:(c + 1) * w] = np.asarray(a) * fundido
    im = Image.merge('RGBA', [Image.new('L', atlas.shape[::-1], v) for v in TINTE] + [Image.fromarray(atlas)])
    im.save(SALIDA / 'sombra.webp', quality=40, alpha_quality=100, method=6)
    datos['sombra'] = {'columnas': COLUMNAS, 'ancho': w, 'alto': h}
    print(f'sombra: {(SALIDA / "sombra.webp").stat().st_size / 1e3:.0f} KB')


def capas(origen, datos):
    destino = SALIDA / 'capas'
    destino.mkdir(parents=True, exist_ok=True)
    peso = cuenta = 0
    galleta_de_abajo = Image.open(origen / 'capas' / 'base-clasica.png').getchannel('A')
    for ruta in sorted((origen / 'capas').glob('*.png')):
        nombre = ruta.stem
        if not nombre.startswith(('base-', 'relleno-', 'tapa-', 'caja-')):
            continue
        im = Image.open(ruta).convert('RGBA')
        if nombre.startswith('relleno-'):
            s = Image.open(ruta.with_name(nombre.replace('relleno-', 'sombra-') + '.png')).getchannel('A').point(lambda v: v * 0.62)
            # El relieve deja motas duras en la sombra: se difuminan, sin que se salgan de la galleta de abajo.
            s = ImageChops.multiply(s.filter(ImageFilter.GaussianBlur(9)), galleta_de_abajo)
            fondo = Image.merge('RGBA', [Image.new('L', im.size, v) for v in TINTE_RELLENO] + [s])
            fondo.alpha_composite(im)
            im = fondo
        if nombre == 'caja-sombra':
            borde = suave(orilla(np.linspace(0, 1, im.width), 0.05))[None, :] * suave(orilla(np.linspace(0, 1, im.height), 0.10))[:, None]
            im.putalpha(Image.fromarray((np.asarray(im.getchannel('A')) * borde).astype(np.uint8)))
        if not nombre.startswith('caja-'):
            im = im.resize((CAPA, CAPA), Image.LANCZOS)
        im.save(destino / f'{nombre}.webp', quality=82, alpha_quality=85, method=5)
        peso += (destino / f'{nombre}.webp').stat().st_size
        cuenta += not nombre.startswith('caja-')
    datos['capas'] = json.loads((origen / 'capas' / 'capas.json').read_text())
    print(f'capas: {cuenta} imágenes de galleta, {peso / 1e6:.2f} MB con la caja')


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--origen', default=str(RAIZ / 'renders'))
    ap.add_argument('--parte', default='galleta,sombra,capas')
    args = ap.parse_args()
    SALIDA.mkdir(parents=True, exist_ok=True)
    datos = json.loads(MANIFIESTO.read_text()) if MANIFIESTO.exists() else {}
    for parte in args.parte.split(','):
        {'galleta': galleta, 'sombra': sombra, 'capas': capas}[parte](Path(args.origen), datos)
    MANIFIESTO.write_text(json.dumps(datos, indent=2) + '\n')
