"""Monta la escena: objetos, luz, cámara y ajustes de render."""
import math
from pathlib import Path

import bpy
import numpy as np

import guion as g
import malla as m
import materiales as mt

AQUI = Path(__file__).parent
SUELO_GALLETA = 0.5
PX_POR_UNIDAD = 360
CENTRO_Y = 660  # altura en el fotograma del centro de la galleta


def crear(nombre, verts, quads, tris=None, material=None, datos=None):
    me = bpy.data.meshes.new(nombre)
    tris = np.zeros((0, 3), int) if tris is None else tris
    me.vertices.add(len(verts))
    me.vertices.foreach_set('co', np.asarray(verts, np.float32).ravel())
    indices = np.concatenate([quads.ravel(), tris.ravel()]).astype(np.int32)
    me.loops.add(len(indices))
    me.loops.foreach_set('vertex_index', indices)
    tam = np.concatenate([np.full(len(quads), 4), np.full(len(tris), 3)])
    me.polygons.add(len(tam))
    me.polygons.foreach_set('loop_start', np.concatenate([[0], np.cumsum(tam)[:-1]]).astype(np.int32))
    for k, v in (datos or {}).items():
        me.attributes.new(k, 'FLOAT', 'POINT').data.foreach_set('value', np.asarray(v, np.float32).ravel())
    me.update(calc_edges=True)
    me.validate()
    me.shade_smooth()
    if material:
        me.materials.append(material)
    ob = bpy.data.objects.new(nombre, me)
    bpy.context.collection.objects.link(ob)
    return ob


def mover(ob, verts):
    ob.data.vertices.foreach_set('co', np.asarray(verts, np.float32).ravel())
    ob.data.update()


def hacer_galleta(nombre, material, semilla, tropezones, material_trozo, filas=520, columnas=1300):
    P, hueco, tueste = m.galleta(semilla, incrustados=tropezones, filas=filas, columnas=columnas)
    quads, tris = m.caras(*P.shape[:2])
    ob = crear(nombre, m.cerrar(P), quads, tris, material, {'hueco': m.cerrar_dato(hueco), 'tueste': m.cerrar_dato(tueste)})
    partes = []
    for i, (centro, t, giro) in enumerate(tropezones):
        v, q = m.trozo(semilla * 100 + i)
        hijo = crear(f'{nombre}-trozo-{i}', v, q, None, material_trozo, {'lado': np.zeros(len(v))})
        hijo.location, hijo.rotation_euler, hijo.scale = centro, giro, (t * 1.12, t * 1.0, t * 0.82)
        hijo.parent = ob
        partes.append(hijo)
    return ob, P, partes


def limpiar():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def luz(nombre, donde, tam, fuerza, color=(1, 1, 1), hacia=(0, 0, 0.4)):
    from mathutils import Vector
    dato = bpy.data.lights.new(nombre, 'AREA')
    dato.shape, dato.size, dato.energy, dato.color = 'DISK', tam, fuerza, color
    ob = bpy.data.objects.new(nombre, dato)
    ob.location = donde
    ob.rotation_euler = (Vector(hacia) - Vector(donde)).to_track_quat('-Z', 'Y').to_euler()
    ob.visible_camera = False
    bpy.context.collection.objects.link(ob)
    return ob


def estudio(muestras=64, hilos=0):
    """Luz de foto de comida: principal por detrás a la izquierda, relleno suave por delante."""
    e = bpy.context.scene
    mundo = bpy.data.worlds.new('mundo')
    mundo.use_nodes = True
    fondo = mundo.node_tree.nodes.get('Background') or mundo.node_tree.nodes.new('ShaderNodeBackground')
    fondo.inputs[0].default_value = (1.0, 0.93, 0.86, 1)
    fondo.inputs[1].default_value = 0.42
    e.world = mundo
    luz('principal', (-3.6, 3.2, 5.2), 2.6, 520, (1, 0.95, 0.88))
    luz('relleno', (3.8, -4.6, 3.4), 5.0, 170, (1, 0.93, 0.86))
    luz('canto', (3.4, 3.6, 1.9), 1.6, 130, (1, 0.90, 0.78))

    plano = crear('suelo', np.array([[-9, -9, 0], [9, -9, 0], [9, 9, 0], [-9, 9, 0]], float), np.array([[0, 1, 2, 3]]), None, mt.liso('suelo', '#E9C9A8', 0.8))
    plano.visible_camera = False

    e.render.engine = 'CYCLES'
    c = e.cycles
    c.device = 'CPU'
    c.samples = muestras
    c.use_adaptive_sampling = True
    c.adaptive_threshold = 0.02
    c.use_denoising = True
    c.denoiser = 'OPENIMAGEDENOISE'
    c.denoising_input_passes = 'RGB_ALBEDO_NORMAL'
    c.max_bounces, c.diffuse_bounces, c.glossy_bounces, c.transmission_bounces = 6, 3, 3, 2
    c.sample_clamp_indirect = 4
    c.seed = 5
    r = e.render
    if hilos:
        r.threads_mode, r.threads = 'FIXED', hilos
    r.use_persistent_data = True
    r.film_transparent = True
    r.resolution_x, r.resolution_y, r.resolution_percentage, r.fps = g.ANCHO, g.ALTO, 100, g.FPS
    r.image_settings.file_format = 'PNG'
    r.image_settings.color_mode = 'RGBA'
    r.image_settings.color_depth = '8'
    r.image_settings.compression = 60
    e.view_settings.view_transform = 'AgX'
    e.view_settings.look = 'AgX - High Contrast'
    e.view_settings.exposure = 0.45
    return plano


def camara():
    dato = bpy.data.cameras.new('camara')
    dato.sensor_width, dato.lens = 36, 85
    dato.shift_y = (CENTRO_Y - g.ALTO / 2) / g.ANCHO
    ob = bpy.data.objects.new('camara', dato)
    bpy.context.collection.objects.link(ob)
    bpy.context.scene.camera = ob
    return ob


def apuntar(cam, grados, centro=(0, 0, 0.25)):
    a = math.radians(grados)
    d = g.ANCHO * cam.data.lens / cam.data.sensor_width / PX_POR_UNIDAD
    cam.location = (centro[0], centro[1] - d * math.cos(a), centro[2] + d * math.sin(a))
    cam.rotation_euler = (math.pi / 2 - a, 0, 0)


def poner_melt(ob, valor):
    ob.data.materials[0].node_tree.nodes['melt'].outputs[0].default_value = valor


MASA_CLASICA = ('#E6AC5C', '#B66C28', '#5F2C0E')


class Torre:
    """Todo lo que se monta durante el scroll."""

    def __init__(self):
        choco = mt.chocolate('pepitas')
        masa = mt.masa('masa', *MASA_CLASICA)
        self.base, P, pepitas = hacer_galleta('galleta', masa, 1, m.trozos(4, 17), choco)
        self.tapa, _, _ = hacer_galleta('tapa', masa, 31, m.trozos(9, 20), choco)

        mapa = np.load(AQUI / 'relieve.npy')
        alto, ancho = mapa.shape

        def relieve(x, y):
            i = np.clip((y + 0.30) * 1000, 0, alto - 1.01)
            j = np.clip((x + 0.58) * 1000, 0, ancho - 1.01)
            i0, j0 = i.astype(int), j.astype(int)
            a, b = i - i0, j - j0
            return (mapa[i0, j0] * (1 - a) + mapa[i0 + 1, j0] * a) * (1 - b) + (mapa[i0, j0 + 1] * (1 - a) + mapa[i0 + 1, j0 + 1] * a) * b

        soporte = m.Rejilla(m.alisar(P[::2, ::2], 11))
        self.onza = m.Onza(soporte, (0.58, 0.30), 0.17, 0.80, {'n': g.CHORRETONES, 'ancho': 0.062, 'cae': 0.40, 'delante': True}, relieve, giro=math.radians(-14))
        self.pepitas = [(p, p.location.copy(), *soporte.cerca(p.location)) for p in pepitas]
        dentro = soporte.en(soporte.arco_de(self.onza.r0), self.onza.a0)[0][..., 2]
        self.apoyo = float(np.percentile(dentro, 85))
        self.choco = self._objeto('onza', self.onza, mt.chocolate())

        P, tueste = m.nube_base()
        self.P_nube = P
        quads, tris = m.caras(*P.shape[:2])
        self.nube = crear('nube', m.cerrar(P), quads, tris, mt.nube(), {'tueste': m.cerrar_dato(tueste)})
        a = np.arctan2(P[..., 1], P[..., 0])
        self.lobulo = 0.07 * np.sin(2 * a + 1) + 0.05 * np.sin(3 * a + 4) + 0.03 * np.sin(5 * a)
        self.z_choco = self.apoyo + 0.035
        self.caida_borde = soporte

        fundida = self._nube_en(g.NUBE_FUNDE[1])
        self.z_nube = float(fundida[..., 2].max())
        sup2 = m.Rejilla(m.sin_pellizco(m.difuminar(fundida[::2, ::2], 4, 4), 45))
        self.dado = m.Onza(sup2, (0.25, 0.25), 0.22, 0.52, {'n': 6, 'ancho': 0.12, 'cae': 0.26, 'delante': True}, None, grueso=0.05, giro=math.radians(20), filas=200, columnas=1100, semilla=8)
        self.caram = self._objeto('caramelo', self.dado, mt.caramelo())

    def _objeto(self, nombre, onza, material):
        P = onza.forma(0, [], 0, 0)
        quads, tris = m.caras(*P.shape[:2])
        return crear(nombre, m.cerrar(P), quads, tris, material, {'lado': m.cerrar_dato(onza.dato(onza.lado))})

    def _nube_en(self, f):
        ancho, alto, derretida = g.nube(f)
        P = self.P_nube.copy()
        P[..., :2] *= (ancho * (1 + derretida * self.lobulo))[..., None]
        P[..., 2] *= alto
        r = np.linalg.norm(P[..., :2], axis=-1)
        P[..., 2] += self.z_choco - 0.10 * derretida * m.suave(0.35, 0.75, r)
        return P

    def _prensar(self, P, f):
        c = g.prensa(f)
        z0 = self.z_choco - 0.05
        P = P.copy()
        P[..., 2] = z0 + (P[..., 2] - z0) * np.where(P[..., 2] > z0, c, 1)
        P[..., :2] *= 1 + (1 - c) * 1.15
        return P

    def poner(self, f):
        # Onza de chocolate
        ob = self.choco
        ob.hide_render = not g.visible(f, g.CHOCOLATE_CAE)
        if not ob.hide_render:
            melt = g.chocolate(f)
            mover(ob, m.cerrar(self.onza.forma(melt, [g.chorreton(f, i) for i in range(g.CHORRETONES)], g.altura(f, g.CHOCOLATE_CAE), self.apoyo)))
            poner_melt(ob, m.suave(0, 1, melt))
            # Las pepitas que cubre el charco se funden con él.
            avance = [g.chorreton(f, i) for i in range(g.CHORRETONES)]
            for p, sitio, arco, angulo, normal in self.pepitas:
                llega = float(self.onza.alcance(np.float32(angulo), avance)[0]) - 0.6 * (1 - m.suave(0, 1, melt))
                hunde = 0.17 * float(m.suave(-0.03, 0.10, llega - arco)) * float(m.suave(0, 0.3, melt))
                p.location = sitio - type(sitio)(normal.tolist()) * hunde
        # Nube
        ob = self.nube
        ob.hide_render = not g.visible(f, g.NUBE_CAE)
        if not ob.hide_render:
            P = self._nube_en(f)
            P[..., 2] += g.altura(f, g.NUBE_CAE)
            mover(ob, m.cerrar(self._prensar(P, f)))
            poner_melt(ob, g.nube(f)[2])
        # Caramelo
        ob = self.caram
        ob.hide_render = not g.visible(f, g.CARAMELO_CAE)
        if not ob.hide_render:
            melt = g.caramelo(f)
            avance = [g.chorreton(f, i, *g.CARAMELO_GOTAS) for i in range(6)]
            mover(ob, m.cerrar(self._prensar(self.dado.forma(melt, avance, g.altura(f, g.CARAMELO_CAE), self.z_nube - 0.02), f)))
            poner_melt(ob, m.suave(0, 1, melt))
        # Tapa
        ob = self.tapa
        ob.hide_render = not g.visible(f, g.TAPA_CAE)
        for hijo in ob.children:
            hijo.hide_render = ob.hide_render
        z0 = self.z_choco - 0.05
        ob.location = (0.03, 0, z0 + (self.z_nube + 0.03 - z0) * g.prensa(f) - 0.02 + g.altura(f, g.TAPA_CAE))
        en_el_aire = min(1, g.altura(f, g.TAPA_CAE) / 2)
        ob.rotation_euler = (math.radians(2.5 + 6 * en_el_aire), math.radians(-2 - 5 * en_el_aire), math.radians(70))
