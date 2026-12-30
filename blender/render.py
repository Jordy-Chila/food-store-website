"""Uso: blender -b --factory-startup -P blender/render.py -- secuencia --fotogramas 1-425 [--sombra] [--muestras 64] [--hilos 28] [--salida renders/galleta]"""
import argparse
import shutil
import sys
import time
from pathlib import Path

import bpy

sys.path.insert(0, str(Path(__file__).parent))
import escena as es  # noqa: E402
import guion as g  # noqa: E402

RAIZ = Path(__file__).parent.parent


def lista(texto):
    todos = []
    for parte in texto.split(','):
        a, _, b = parte.partition('-')
        todos += range(int(a), int(b or a) + 1)
    return todos


ap = argparse.ArgumentParser()
ap.add_argument('--fotogramas', default=f'1-{g.FOTOGRAMAS}')
ap.add_argument('--sombra', action='store_true')
ap.add_argument('--muestras', type=int, default=64)
ap.add_argument('--hilos', type=int, default=0)
ap.add_argument('--escala', type=int, default=100)
ap.add_argument('--salida')
ap.add_argument('--blend', help='guarda además la escena del último fotograma en este .blend')
args = ap.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])

inicio = time.time()
es.limpiar()
plano = es.estudio(args.muestras, args.hilos)
cam = es.camara()
torre = es.Torre()
r = bpy.context.scene.render
salida = Path(args.salida) if args.salida else RAIZ / 'renders' / ('sombra' if args.sombra else 'galleta')
salida = salida.resolve()
salida.mkdir(parents=True, exist_ok=True)
r.resolution_percentage = args.escala
if args.sombra:
    # Solo la sombra del suelo: la comida no se ve, pero sigue tapando la luz.
    plano.visible_camera = True
    plano.is_shadow_catcher = True
    for ob in bpy.data.objects:
        if ob.type == 'MESH' and ob is not plano:
            ob.visible_camera = False
print(f'escena lista en {time.time() - inicio:.1f} s', flush=True)

hechos = {}
for f in lista(args.fotogramas):
    destino = salida / f'{f:04d}.png'
    estado = g.estado(f)
    if destino.exists() and not args.salida:
        hechos.setdefault(estado, destino)
        continue
    if estado in hechos:
        shutil.copyfile(hechos[estado], destino)
        print(f'fotograma {f} copiado', flush=True)
        continue
    t = time.time()
    torre.poner(f)
    es.apuntar(cam, g.elevacion(f))
    r.filepath = str(destino)
    bpy.ops.render.render(write_still=True)
    hechos[estado] = destino
    print(f'fotograma {f} en {time.time() - t:.1f} s', flush=True)
if args.blend:
    bpy.ops.wm.save_as_mainfile(filepath=str(Path(args.blend).resolve()))
print(f'total {time.time() - inicio:.1f} s')
