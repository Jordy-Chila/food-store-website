"""Las capas del configurador y la caja, todas con la misma cámara ortográfica. `scripts/miga-web.py` las deja en 24 imágenes.

Uso: blender -b --factory-startup -P blender/capas.py -- [--solo base-,caja] [--escala 100] [--muestras 96]
"""
import argparse
import json
import math
import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
import escena as es  # noqa: E402
import malla as m  # noqa: E402
import materiales as mt  # noqa: E402

RAIZ = Path(__file__).parent.parent
GRADOS = 55
LADO = 2.75          # unidades que abarca cada capa cuadrada
CENTRO = 0.36        # altura del plano que queda en el centro de la capa
PASO = 2.36          # distancia entre huecos de la caja
CAJA = (8.0, 5.7)    # unidades que abarca la imagen de la caja
CAJA_SUBE = 0.35
PARED = 0.52

ap = argparse.ArgumentParser()
ap.add_argument('--solo', default='')
ap.add_argument('--escala', type=int, default=100)
ap.add_argument('--muestras', type=int, default=96)
ap.add_argument('--hilos', type=int, default=0)
ap.add_argument('--salida', default=str(RAIZ / 'renders' / 'capas'))
args = ap.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])
salida = Path(args.salida).resolve()
salida.mkdir(parents=True, exist_ok=True)

MASAS = {
    'clasica': (es.MASA_CLASICA, mt.chocolate, {}),
    'cacao': (('#6B3A20', '#46210F', '#220D05'), mt.liso, {'color': '#F3E3C4', 'rugoso': 0.35, 'sss': 0.2}),
    'pistacho': (('#CBBF7C', '#99924A', '#5A4A1C'), mt.liso, {'color': '#6F8C34', 'rugoso': 0.5, 'sss': 0.1}),
    'red-velvet': (('#A52A25', '#701216', '#360608'), mt.liso, {'color': '#F6E9D3', 'rugoso': 0.35, 'sss': 0.2}),
}
TAPAS = ('entera', 'media', 'sin')

es.limpiar()
plano = es.estudio(args.muestras, args.hilos)
r = bpy.context.scene.render
r.resolution_percentage = args.escala

cam = bpy.data.objects.new('camara', bpy.data.cameras.new('camara'))
cam.data.type = 'ORTHO'
bpy.context.collection.objects.link(cam)
bpy.context.scene.camera = cam


def encuadrar(ancho, alto, pixeles, centro_z):
    a = math.radians(GRADOS)
    cam.data.ortho_scale = max(ancho, alto)
    cam.location = (0, -20 * math.cos(a), centro_z + 20 * math.sin(a))
    cam.rotation_euler = (math.pi / 2 - a, 0, 0)
    r.resolution_x, r.resolution_y = round(ancho * pixeles), round(alto * pixeles)


def quiere(nombre):
    return not args.solo or any(nombre.startswith(p) for p in args.solo.split(','))


def familia(ob):
    return [ob, *ob.children_recursive]


def ver(ob, si=True, camara=True, sombra=False, recorta=False):
    for o in familia(ob):
        o.is_holdout = recorta
        o.hide_render = not si
        o.visible_camera = camara
        o.is_shadow_catcher = sombra


def foto(nombre):
    r.filepath = str(salida / f'{nombre}.png')
    bpy.ops.render.render(write_still=True)
    print('capa', nombre, flush=True)


# ---------- masas: la misma forma para las cuatro, así todo encaja ----------
materiales = {}
for nombre, (tonos, hacer, extra) in MASAS.items():
    trozo = hacer(f'trozo-{nombre}', **extra) if extra else hacer(f'trozo-{nombre}')
    materiales[nombre] = (mt.masa(f'masa-{nombre}', *tonos), trozo)


def vestir(ob, masa):
    material, trozo = materiales[masa]
    for o in familia(ob):
        o.data.materials[0] = trozo if '-trozo-' in o.name else material


base, P, _ = es.hacer_galleta('base', materiales['clasica'][0], 1, m.trozos(4, 17), materiales['clasica'][1])
soporte = m.Rejilla(m.alisar(P[::2, ::2], 11))
entera, _, _ = es.hacer_galleta('entera', materiales['clasica'][0], 31, m.trozos(9, 20), materiales['clasica'][1])


def media_tapa():
    """Media galleta: un corte irregular con la miga a la vista."""
    ob, _, partes = es.hacer_galleta('media', materiales['clasica'][0], 31, m.trozos(9, 20), materiales['clasica'][1])
    n = 220
    u, v = np.meshgrid(np.linspace(-1.6, 1.6, n), np.linspace(-0.3, 1.2, n), indexing='ij')
    q = np.stack([u, v, np.zeros_like(u)], -1)
    hondo = 0.10 * m.ruido(q * 1.8, 51) + 0.06 * m.ruido(q * 5, 52) + 0.035 * m.ruido(q * 13, 53) + 0.015 * m.ruido(q * 30, 54)
    cara = np.stack([u, hondo, v], -1).reshape(-1, 3)
    fondo = cara * np.array([1, 0, 1]) + np.array([0, -1.8, 0])
    i, j = np.meshgrid(np.arange(n - 1), np.arange(n - 1), indexing='ij')
    i, j = i.ravel(), j.ravel()
    quad = np.stack([i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j], -1)
    borde = [k * n for k in range(n)] + [(n - 1) * n + k for k in range(1, n)] + [k * n + n - 1 for k in range(n - 2, -1, -1)] + [k for k in range(n - 2, 0, -1)]
    borde = np.array(borde)
    sig = np.roll(borde, -1)
    t = n * n
    lados = np.stack([borde, sig, sig + t, borde + t], -1)
    caras = np.concatenate([quad, quad[:, ::-1] + t, lados])
    molde = es.crear('molde', np.concatenate([cara, fondo]), caras, None, None, {'hueco': np.full(2 * t, 0.9), 'tueste': np.full(2 * t, 0.12)})
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(molde.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(molde.data)
    bm.free()
    corte = ob.modifiers.new('corte', 'BOOLEAN')
    corte.operation, corte.solver, corte.object = 'DIFFERENCE', 'MANIFOLD', molde
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    bpy.ops.object.modifier_apply(modifier='corte')
    bpy.data.objects.remove(molde)
    for p in partes:
        if p.location.y < 0.03:
            bpy.data.objects.remove(p)
    print('media tapa:', len(ob.data.vertices), 'vértices', flush=True)
    return ob


media = media_tapa()

# ---------- rellenos ----------
choco, caram = mt.chocolate('relleno-chocolate'), mt.caramelo()
for mat in (choco, caram):
    mat.node_tree.nodes['melt'].outputs[0].default_value = 1
a = mt.Arbol('mermelada')
rojo = a.rampa(a.ruido(5, 5), [(0.3, mt.rgb('#7A0318')), (0.7, mt.rgb('#C20E33'))])
mermelada = a.salida(a.principled(Base_Color=rojo, Roughness=0.10, Coat_Weight=0.5, Coat_Roughness=0.04, Normal=a.relieve(a.ruido(16, 4), 0.5, 0.03), Subsurface_Weight=0.3, Subsurface_Radius=(1, 0.1, 0.1), Subsurface_Scale=0.08))
a = mt.Arbol('fruta')
fruta = a.salida(a.principled(Base_Color=a.rampa(a.ruido(4, 2), [(0.3, mt.rgb('#B80D30')), (0.7, mt.rgb('#E0355A'))]), Roughness=0.32, Subsurface_Weight=0.4, Subsurface_Radius=(1, 0.2, 0.2), Subsurface_Scale=0.05))

ALCANCE = {'entera': 0.95, 'media': 0.88, 'sin': 0.80}
CAE = {'entera': 0.34, 'media': 0.34, 'sin': 0.38}


def charco(nombre, material, tapa, semilla, grueso, dos_tonos=False, gotas=9):
    onza = m.Onza(soporte, (0.58, 0.30), 0.17, ALCANCE[tapa], {'n': gotas, 'ancho': 0.068, 'cae': CAE[tapa], 'delante': True}, None, grueso=grueso, giro=math.radians(-14), semilla=semilla)
    G = onza.forma(1, [1] * gotas, 0, 0.5)
    quads, tris = m.caras(*G.shape[:2])
    lado = m.cerrar_dato(onza.dato(onza.lado)) if dos_tonos else np.zeros(G.shape[0] * G.shape[1] + 2)
    return es.crear(nombre, m.cerrar(G), quads, tris, material, {'lado': lado})


def frambuesa(donde, tam, giro, azar):
    """Una frambuesa entera: granos sobre un huevo hueco."""
    bola, caras = m.trozo(5, 0)
    bola = bola / np.linalg.norm(bola, axis=1, keepdims=True)
    vs, qs = [], []
    filas = [(0.05, 1), (0.42, 6), (0.80, 10), (1.20, 12), (1.62, 12), (2.05, 9)]
    for k, (phi, n) in enumerate(filas):
        for i in range(n):
            t = (i + 0.5 * (k % 2)) / n * m.TAU
            c = np.array([math.sin(phi) * math.cos(t) * 0.78, math.sin(phi) * math.sin(t) * 0.78, math.cos(phi)])
            qs.append(caras + len(vs) * len(bola))
            vs.append(bola * (0.235 + 0.03 * azar.random()) + c)
    v = np.concatenate(vs)
    ob = es.crear('frambuesa', v, np.concatenate(qs), None, fruta)
    ob.location, ob.scale, ob.rotation_euler = donde, (tam,) * 3, giro
    return ob


def crear_relleno(cual, tapa):
    """Devuelve los objetos del relleno y la altura a la que apoya la tapa."""
    if cual == 'chocolate':
        obs = [charco('r', choco, tapa, 3, 0.085 if tapa == 'entera' else 0.06, True)]
        if tapa != 'entera':
            for i, (x, y, t) in enumerate([(0.30, -0.34, 0.15), (-0.16, -0.46, 0.12), (0.52, -0.02, 0.11)] + ([(-0.38, 0.05, 0.16), (0.10, 0.22, 0.14)] if tapa == 'sin' else [])):
                v, q = m.trozo(700 + i)
                ob = es.crear('t', v, q, None, choco, {'lado': np.full(len(v), float(i % 2))})
                ob.location, ob.scale, ob.rotation_euler = (x, y, 0.60), (t, t * 0.9, t * 0.8), (i, 2 * i, 3 * i)
                obs.append(ob)
        return obs, 0.56
    if cual == 'caramelo':
        return [charco('r', caram, tapa, 12, 0.095 if tapa == 'entera' else 0.075, gotas=11)], 0.57
    if cual == 'frambuesa':
        obs = [charco('r', mermelada, tapa, 27, 0.095 if tapa == 'entera' else 0.07, gotas=8)]
        azar = np.random.default_rng(3)
        sitios = {'entera': [], 'media': [(0.26, -0.42, 0.62), (-0.24, -0.50, 0.61)], 'sin': [(0.30, -0.22, 0.64), (-0.32, -0.28, 0.64), (0.02, 0.26, 0.66)]}[tapa]
        for i, d in enumerate(sitios):
            obs.append(frambuesa(d, 0.185, (1.2 + 0.4 * i, 0.5 - 0.7 * i, 2.1 * i), azar))
        return obs, 0.57
    ancho, alto, lobulo = {'entera': (2.42, 0.36, 0.45), 'media': (1.85, 0.47, 1), 'sin': (1.6, 0.60, 1)}[tapa]
    N, tueste = m.nube_base()
    t = np.arctan2(N[..., 1], N[..., 0])
    N[..., :2] *= (ancho * (1 + lobulo * (0.06 * np.sin(2 * t + 1) + 0.05 * np.sin(3 * t + 4) + 0.03 * np.sin(5 * t))))[..., None]
    N[..., 2] = N[..., 2] * alto + 0.50 - 0.13 * m.suave(0.35, 0.95, np.linalg.norm(N[..., :2], axis=-1))
    mat = mt.nube()
    mat.node_tree.nodes['melt'].outputs[0].default_value = 0.85
    quads, tris = m.caras(*N.shape[:2])
    return [es.crear('r', m.cerrar(N), quads, tris, mat, {'tueste': m.cerrar_dato(tueste)})], 0.48 + 0.58 * alto


def poner_tapa(tapa, z):
    for ob in (entera, media):
        ver(ob, False)
    if tapa == 'sin':
        return None
    ob = entera if tapa == 'entera' else media
    ver(ob, True, camara=False)
    if tapa == 'entera':
        ob.location, ob.rotation_euler = (0.02, 0.02, z - 0.03), (math.radians(2), math.radians(-2), math.radians(70))
    else:
        ob.location, ob.rotation_euler = (-0.02, 0.06, z - 0.02), (math.radians(3), math.radians(-3), math.radians(24))
    return ob


ALTURA_TAPA = 0.62  # la misma para los cuatro rellenos: así cualquier tapa sirve con cualquiera
encuadrar(LADO, LADO, 400, CENTRO)

ver(entera, False)
ver(media, False)
for masa in MASAS:
    if quiere(f'base-{masa}'):
        ver(base)
        vestir(base, masa)
        foto(f'base-{masa}')

for tapa in ('entera', 'media'):
    ob = poner_tapa(tapa, ALTURA_TAPA)
    ver(base, True, camara=False)
    for masa in MASAS:
        if quiere(f'tapa-{masa}-{tapa}'):
            ver(ob)
            vestir(ob, masa)
            vestir(base, masa)
            foto(f'tapa-{masa}-{tapa}')

vestir(base, 'clasica')
for cual in ('chocolate', 'nube', 'caramelo', 'frambuesa'):
    for tapa in TAPAS:
        if not quiere(f'relleno-{cual}-{tapa}'):
            continue
        obs, _ = crear_relleno(cual, tapa)
        poner_tapa(tapa, ALTURA_TAPA)
        # El relleno y la sombra que deja en la base van por separado: así la sombra se puede teñir y vale para las cuatro masas.
        ver(base, True, recorta=True)
        foto(f'relleno-{cual}-{tapa}')
        ver(base, True, sombra=True)
        for ob in obs:
            ver(ob, True, camara=False)
        foto(f'sombra-{cual}-{tapa}')
        for ob in obs:
            bpy.data.objects.remove(ob)

# ---------- caja ----------
if quiere('caja'):
    for ob in (base, entera, media):
        ver(ob, False)
    encuadrar(*CAJA, 250, CAJA_SUBE)
    ax, ay, g = PASO * 1.5 + 0.10, PASO + 0.10, 0.05
    carton = mt.Arbol('carton')
    carton = carton.salida(carton.principled(Base_Color=mt.rgb('#FFFDF8'), Roughness=0.7, Specular_IOR_Level=0.2))
    papel = mt.Arbol('papel')
    papel = papel.salida(papel.principled(Base_Color=mt.rgb('#E2CDAA'), Roughness=0.85, Specular_IOR_Level=0.1, Normal=papel.relieve(papel.ruido(2.2, 5, 0.8), 0.25, 0.10)))

    def tabla(x0, x1, y0, y1, z0, z1, mat):
        v = np.array([[x, y, z] for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)], float)
        q = np.array([[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]])
        ob = es.crear('tabla', v, q, None, mat)
        ob.data.shade_flat()
        borde = ob.modifiers.new('b', 'BEVEL')
        borde.width, borde.segments = 0.016, 3
        return ob
    detras = [tabla(-ax, ax, -ay, ay, -0.04, 0, papel), tabla(-ax - g, ax + g, ay, ay + g, -0.04, PARED, carton), tabla(-ax - g, -ax, -ay, ay, -0.04, PARED, carton), tabla(ax, ax + g, -ay, ay, -0.04, PARED, carton)]
    delante = tabla(-ax - g, ax + g, -ay - g, -ay, -0.04, PARED, carton)
    plano.location.z = -0.05
    plano.hide_render = True
    delante.visible_camera = False
    foto('caja-fondo')
    delante.visible_camera = True
    for ob in detras:
        ob.visible_camera = False
    foto('caja-frente')
    plano.hide_render = False
    plano.visible_camera, plano.is_shadow_catcher = True, True
    delante.visible_camera = False
    foto('caja-sombra')

seno, coseno = math.sin(math.radians(GRADOS)), math.cos(math.radians(GRADOS))
en_pantalla = lambda y, z, centro: (z - centro) * coseno + y * seno  # noqa: E731
datos = {
    'galleta': {'lado': LADO, 'suelo': round(0.5 - en_pantalla(0, 0, CENTRO) / LADO, 5)},
    'caja': {'ancho': CAJA[0], 'alto': CAJA[1],
             'pared': {'izquierda': round(0.5 + (-PASO * 1.5 - 0.15) / CAJA[0], 5), 'arriba': round(0.5 - en_pantalla(-PASO - 0.15, PARED, CAJA_SUBE) / CAJA[1], 5), 'abajo': round(0.5 - en_pantalla(-PASO - 0.15, -0.04, CAJA_SUBE) / CAJA[1], 5)},
             'huecos': [[round(0.5 + (c - 1) * PASO / CAJA[0], 5), round(0.5 - en_pantalla((0.5 - f) * PASO, 0, CAJA_SUBE) / CAJA[1], 5)] for f in range(2) for c in range(3)]},
}
(salida / 'capas.json').write_text(json.dumps(datos, indent=1))
print('listo')
