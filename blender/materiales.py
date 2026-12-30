"""Materiales de Cycles."""
import bpy


def rgb(hexa):
    canal = [int(hexa[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in canal) + (1.0,)


class Arbol:
    def __init__(self, nombre):
        self.mat = bpy.data.materials.new(nombre)
        self.mat.use_nodes = True
        self.t = self.mat.node_tree
        self.t.nodes.clear()
        self.coord = self.nodo('ShaderNodeTexCoord').outputs['Object']

    def nodo(self, tipo, entradas=None, **props):
        n = self.t.nodes.new(tipo)
        for k, v in props.items():
            setattr(n, k, v)
        for k, v in (entradas or {}).items():
            if isinstance(v, bpy.types.NodeSocket):
                self.t.links.new(v, n.inputs[k])
            else:
                n.inputs[k].default_value = v
        return n

    def dato(self, nombre):
        return self.nodo('ShaderNodeAttribute', attribute_name=nombre).outputs['Fac']

    def ruido(self, escala, detalle=3.0, distorsion=0.0):
        return self.nodo('ShaderNodeTexNoise', {'Vector': self.coord, 'Scale': escala, 'Detail': detalle, 'Distortion': distorsion}).outputs[0]

    def rampa(self, fac, puntos):
        n = self.nodo('ShaderNodeValToRGB', {'Fac': fac})
        r = n.color_ramp
        while len(r.elements) < len(puntos):
            r.elements.new(0.5)
        for e, (pos, color) in zip(r.elements, puntos):
            e.position = pos
            e.color = color if isinstance(color, tuple) else (color, color, color, 1)
        return n.outputs['Color']

    def mezcla(self, fac, a, b, modo='MIX'):
        n = self.nodo('ShaderNodeMix', data_type='RGBA', blend_type=modo)
        for i, v in ((0, fac), (6, a), (7, b)):
            if isinstance(v, bpy.types.NodeSocket):
                self.t.links.new(v, n.inputs[i])
            else:
                n.inputs[i].default_value = v
        return n.outputs[2]

    def cuenta(self, op, a, b=0.0, c=0.0, tope=False):
        n = self.nodo('ShaderNodeMath', operation=op, use_clamp=tope)
        for i, v in enumerate((a, b, c)):
            if isinstance(v, bpy.types.NodeSocket):
                self.t.links.new(v, n.inputs[i])
            else:
                n.inputs[i].default_value = v
        return n.outputs[0]

    def relieve(self, alto, fuerza, distancia, normal=None):
        e = {'Height': alto, 'Strength': fuerza, 'Distance': distancia}
        if normal is not None:
            e['Normal'] = normal
        return self.nodo('ShaderNodeBump', e).outputs[0]

    def principled(self, **e):
        return self.nodo('ShaderNodeBsdfPrincipled', {k.replace('_', ' '): v for k, v in e.items()}).outputs[0]

    def salida(self, shader):
        self.nodo('ShaderNodeOutputMaterial', {'Surface': shader})
        return self.mat


def masa(nombre, claro, tostado, oscuro):
    a = Arbol(nombre)
    tueste, hueco = a.dato('tueste'), a.dato('hueco')
    motas = a.cuenta('MULTIPLY_ADD', a.ruido(9, 5), 0.5, -0.25)
    color = a.rampa(a.cuenta('ADD', tueste, motas, tope=True), [(0.10, rgb(claro)), (0.52, rgb(tostado)), (0.98, rgb(oscuro))])
    color = a.mezcla(a.cuenta('MULTIPLY', hueco, 0.75), color, rgb(claro))
    grano = a.rampa(a.ruido(70, 2), [(0.38, 0.72), (0.62, 1.12)])
    color = a.mezcla(0.55, color, grano, 'MULTIPLY')
    n = a.relieve(a.ruido(32, 6), 0.45, 0.022)
    n = a.relieve(a.ruido(120, 3), 0.35, 0.007, n)
    return a.salida(a.principled(Base_Color=color, Roughness=0.62, Specular_IOR_Level=0.32, Normal=n, Subsurface_Weight=0.10, Subsurface_Radius=(0.5, 0.25, 0.1), Subsurface_Scale=0.05))


def chocolate(nombre='chocolate', uno='#3C1503', otro='#8A4A20'):
    """Dos acabados, sólido y fundido, mezclados por el valor `melt`."""
    a = Arbol(nombre)
    melt = a.nodo('ShaderNodeValue')
    melt.name = 'melt'
    lado = a.dato('lado')
    color = a.mezcla(lado, rgb(uno), rgb(otro))
    velo = a.rampa(a.ruido(6, 6, 0.6), [(0.35, 1.0), (0.75, 1.25)])
    seco = a.principled(Base_Color=a.mezcla(0.6, color, velo, 'MULTIPLY'), Roughness=0.36, Specular_IOR_Level=0.45, Normal=a.relieve(a.ruido(45, 4), 0.10, 0.006))
    liquido = a.principled(Base_Color=color, Roughness=0.17, Specular_IOR_Level=0.55, Coat_Weight=0.2, Coat_Roughness=0.05, Normal=a.relieve(a.ruido(3.2, 2), 0.06, 0.05))
    return a.salida(a.nodo('ShaderNodeMixShader', {0: melt.outputs[0], 1: seco, 2: liquido}).outputs[0])


def caramelo():
    a = Arbol('caramelo')
    melt = a.nodo('ShaderNodeValue')
    melt.name = 'melt'
    color = a.rampa(a.ruido(2.5, 3), [(0.3, rgb('#A84E07')), (0.7, rgb('#CF7410'))])
    comun = dict(Base_Color=color, Subsurface_Weight=0.35, Subsurface_Radius=(1.0, 0.36, 0.05), Subsurface_Scale=0.08)
    seco = a.principled(Roughness=0.38, Normal=a.relieve(a.ruido(30, 4), 0.12, 0.008), **comun)
    liquido = a.principled(Roughness=0.10, Coat_Weight=0.6, Coat_Roughness=0.03, **comun)
    return a.salida(a.nodo('ShaderNodeMixShader', {0: melt.outputs[0], 1: seco, 2: liquido}).outputs[0])


def nube():
    a = Arbol('nube')
    melt = a.nodo('ShaderNodeValue')
    melt.name = 'melt'
    tueste = a.dato('tueste')
    calor = a.cuenta('MULTIPLY', tueste, a.cuenta('MULTIPLY_ADD', melt.outputs[0], 0.62, 0.40), tope=True)
    color = a.rampa(calor, [(0.12, rgb('#FFF6EA')), (0.38, rgb('#F0C586')), (0.66, rgb('#C07432')), (0.96, rgb('#7A3E18'))])
    n = a.relieve(a.ruido(55, 4), 0.16, 0.006)
    return a.salida(a.principled(Base_Color=color, Roughness=0.55, Specular_IOR_Level=0.3, Normal=n, Subsurface_Weight=0.65, Subsurface_Radius=(0.9, 0.65, 0.45), Subsurface_Scale=0.10))


def liso(nombre, color, rugoso=0.4, sss=0.0):
    a = Arbol(nombre)
    tono = a.mezcla(0.5, rgb(color), a.rampa(a.ruido(7, 4), [(0.3, 0.75), (0.7, 1.2)]), 'MULTIPLY')
    return a.salida(a.principled(Base_Color=tono, Roughness=rugoso, Normal=a.relieve(a.ruido(28, 4), 0.2, 0.01), Subsurface_Weight=sss, Subsurface_Radius=(0.6, 0.4, 0.2), Subsurface_Scale=0.06))
