"""Geometría con numpy: galletas, onzas que se derriten y nube."""
import numpy as np

F = np.float32
TAU = 2 * np.pi


# ---------- ruido ----------
def _hash(i, j, k, semilla):
    h = (i.astype(np.uint32) * np.uint32(374761393)) ^ (j.astype(np.uint32) * np.uint32(668265263)) ^ (k.astype(np.uint32) * np.uint32(2147483647)) ^ np.uint32((semilla * 1274126177) & 0xFFFFFFFF)
    h = (h ^ (h >> np.uint32(13))) * np.uint32(1274126177)
    h = (h ^ (h >> np.uint32(16))) * np.uint32(2654435761)
    return h ^ (h >> np.uint32(15))


_g = np.random.default_rng(7).normal(size=(256, 3))
_GRAD = (_g / np.linalg.norm(_g, axis=1, keepdims=True)).astype(F)


def ruido(p, semilla=0):
    """Ruido de gradiente 3D, más o menos entre −0,7 y 0,7."""
    p = np.asarray(p, F)
    c = np.floor(p)
    f = p - c
    c = c.astype(np.int64) + 10000
    u = f * f * f * (f * (f * 6 - 15) + 10)
    total = np.zeros(p.shape[:-1], F)
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                g = _GRAD[_hash(c[..., 0] + dx, c[..., 1] + dy, c[..., 2] + dz, semilla) & np.uint32(255)]
                punto = g[..., 0] * (f[..., 0] - dx) + g[..., 1] * (f[..., 1] - dy) + g[..., 2] * (f[..., 2] - dz)
                total += punto * np.abs(1 - dx - u[..., 0]) * np.abs(1 - dy - u[..., 1]) * np.abs(1 - dz - u[..., 2])
    return total


def celdas(p, semilla=0):
    """Distancias al punto más cercano y al segundo (Worley)."""
    p = np.asarray(p, F)
    c = np.floor(p)
    f = p - c
    c = c.astype(np.int64) + 10000
    d1 = np.full(p.shape[:-1], 9, F)
    d2 = d1.copy()
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            for dz in (-1, 0, 1):
                h = _hash(c[..., 0] + dx, c[..., 1] + dy, c[..., 2] + dz, semilla)
                q = np.stack([(h & np.uint32(1023)) / 1023, ((h >> np.uint32(10)) & np.uint32(1023)) / 1023, ((h >> np.uint32(20)) & np.uint32(1023)) / 1023], -1).astype(F)
                d = np.sqrt((((q + np.array([dx, dy, dz], F)) - f) ** 2).sum(-1))
                cerca = d < d1
                d2 = np.where(cerca, d1, np.minimum(d2, d))
                d1 = np.where(cerca, d, d1)
    return d1, d2


def suave(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# ---------- superficies de revolución en rejilla (arco × ángulo) ----------
def normales(P):
    du = np.gradient(P, axis=0)
    dv = np.roll(P, -1, 1) - np.roll(P, 1, 1)
    n = np.cross(du, dv)
    n /= np.linalg.norm(n, axis=-1, keepdims=True) + 1e-9
    return n


def difuminar(a, filas, columnas):
    """Desenfoque gaussiano; en el ángulo da la vuelta."""
    def nucleo(s):
        x = np.arange(-int(3 * s) - 1, int(3 * s) + 2)
        k = np.exp(-0.5 * (x / s) ** 2)
        return (k / k.sum()).astype(F), len(x) // 2
    k, r = nucleo(filas)
    ext = np.concatenate([np.roll(a[1:r + 1][::-1], a.shape[1] // 2, 1), a, np.repeat(a[-1:], r, 0)], 0)
    a = sum(w * ext[i:i + len(a)] for i, w in enumerate(k))
    k, r = nucleo(columnas)
    ext = np.concatenate([a[:, -r:], a, a[:, :r]], 1)
    n = a.shape[1]
    return sum(w * ext[:, i:i + n] for i, w in enumerate(k))


def sin_pellizco(P, filas=36):
    """Cerca del polo todas las columnas se juntan; ahí la superficie pasa a ser un casquete liso."""
    P = P.copy()
    m = P.shape[1]
    a = np.arange(m) / m * TAU
    r = np.linalg.norm(P[:filas, :, :2], axis=-1).mean(1)[:, None]
    liso = np.stack([r * np.cos(a), r * np.sin(a), np.repeat(P[:filas, :, 2].mean(1)[:, None], m, 1)], -1)
    k = suave(0, 1, np.arange(filas) / filas)[:, None, None]
    P[:filas] = liso * (1 - k) + P[:filas] * k
    return P.astype(F)


def alisar(P, sigma, sigma_fino=5):
    """Versión suave de una superficie que nunca queda por debajo de sus bultos."""
    B = difuminar(P, sigma, sigma)
    N = normales(B)
    asoma = np.maximum(((P - B) * N).sum(-1), 0)[..., None]
    sube = 0.85 + 0.45 * suave(0.55, 0.85, N[..., 2:])
    return sin_pellizco(B + N * (sube * difuminar(difuminar(asoma, sigma_fino, sigma_fino), sigma_fino, sigma_fino) + 0.004))


class Rejilla:
    """Superficie sobre la que resbala lo derretido."""

    def __init__(self, P):
        self.P = P.astype(F)
        self.N = normales(P).astype(F)
        paso = np.linalg.norm(np.diff(P, axis=0), axis=-1).mean(1)
        self.arco = np.concatenate([[0], np.cumsum(paso)]).astype(F)
        radio = np.linalg.norm(P[..., :2], axis=-1).mean(1)
        k = int(radio.argmax())
        self._r, self._s = np.maximum.accumulate(radio[:k + 1]), self.arco[:k + 1]

    def arco_de(self, r):
        return np.interp(r, self._r, self._s).astype(F)

    def cerca(self, punto):
        """(arco, ángulo, normal) del punto de la superficie más cercano."""
        i, j = np.unravel_index(((self.P - np.asarray(punto, F)) ** 2).sum(-1).argmin(), self.P.shape[:2])
        return float(self.arco[i]), j / self.P.shape[1] * TAU, self.N[i, j]

    def en(self, s, angulo):
        n, m, _ = self.P.shape
        i = np.interp(s, self.arco, np.arange(n))
        j = (angulo / TAU * m) % m
        i0 = np.clip(i.astype(int), 0, n - 2)
        j0 = j.astype(int) % m
        a = (i - i0)[..., None].astype(F)
        b = (j - np.floor(j))[..., None].astype(F)
        j1 = (j0 + 1) % m

        def mezcla(G):
            return (G[i0, j0] * (1 - a) + G[i0 + 1, j0] * a) * (1 - b) + (G[i0, j1] * (1 - a) + G[i0 + 1, j1] * a) * b
        nrm = mezcla(self.N)
        return mezcla(self.P), nrm / (np.linalg.norm(nrm, axis=-1, keepdims=True) + 1e-9)


def perfil(radio, alto, borde=0.5, arriba=0.75, abajo=0.42, filas=420):
    """Curva (r, z) de arriba a abajo, repartida por longitud."""
    phi = np.linspace(1e-5, np.pi - 1e-5, 60000)
    c = np.cos(phi)
    r = radio * np.sin(phi) ** borde
    z = alto * (0.5 + 0.5 * np.sign(c) * np.abs(c) ** np.where(c > 0, arriba, abajo))
    s = np.concatenate([[0], np.cumsum(np.hypot(np.diff(r), np.diff(z)))])
    pasos = np.linspace(0.003, s[-1] - 0.003, filas)
    return np.interp(pasos, s, r), np.interp(pasos, s, z)


def girar(r, z, columnas):
    a = np.arange(columnas) / columnas * TAU
    return np.stack([r[:, None] * np.cos(a), r[:, None] * np.sin(a), np.repeat(z[:, None], columnas, 1)], -1).astype(F)


def caras(filas, columnas):
    """Cuadriláteros de la rejilla más dos abanicos que cierran los polos."""
    i = np.arange(filas - 1)[:, None]
    j = np.arange(columnas)[None, :]
    k = (j + 1) % columnas
    quads = np.stack(np.broadcast_arrays(i * columnas + j, (i + 1) * columnas + j, (i + 1) * columnas + k, i * columnas + k), -1).reshape(-1, 4)
    n = filas * columnas
    j = np.arange(columnas)
    k = (j + 1) % columnas
    arriba = np.stack([np.full(columnas, n), j, k], -1)
    ultima = (filas - 1) * columnas
    abajo = np.stack([np.full(columnas, n + 1), ultima + k, ultima + j], -1)
    return quads, np.concatenate([arriba, abajo])


def cerrar(P):
    return np.concatenate([P.reshape(-1, 3), P[0].mean(0, keepdims=True), P[-1].mean(0, keepdims=True)]).astype(F)


def cerrar_dato(a):
    return np.concatenate([a.reshape(-1), [a[0].mean()], [a[-1].mean()]]).astype(F)


# ---------- galleta ----------
def trozos(semilla, cuantos, radio=1.0, alto=0.5, dentro=0.0):
    """Centros, tamaños y giros de los trozos que lleva la masa."""
    azar = np.random.default_rng(semilla)
    puestos = []
    intentos = 0
    while len(puestos) < cuantos and intentos < 6000:
        intentos += 1
        lado = azar.random() < 0.36
        a = azar.random() * TAU
        if lado:
            r, z = radio * (0.95 + 0.04 * azar.random()), alto * (0.35 + 0.4 * azar.random())
        else:
            r = radio * (dentro + (0.86 - dentro) * np.sqrt(azar.random()))
            z = alto * (0.985 - 0.14 * (r / radio) ** 4)
        t = 0.075 + 0.085 * azar.random() ** 1.5
        c = np.array([r * np.cos(a), r * np.sin(a), z])
        if all(np.linalg.norm(c - o[0]) > (t + o[1]) * 1.25 for o in puestos):
            puestos.append((c, t, azar.random(3) * TAU))
    return puestos


def galleta(semilla=1, radio=1.0, alto=0.5, filas=520, columnas=1300, incrustados=()):
    r, z = perfil(radio, alto, filas=filas)
    base = girar(r, z, columnas)
    N = normales(base)
    fuera = suave(0.02, 0.2, base[..., 2])
    q = base * np.array([1, 1, 1.25], F)

    def capas(x, octavas, semilla, caida=0.55):
        return sum(ruido(x * 2.03 ** k, semilla + 20 * k) * caida ** k for k in range(octavas))

    grande = ruido(q * 1.35, semilla) * 0.11 + ruido(q * 2.7, semilla + 1) * 0.05
    doblado = q + 0.16 * np.stack([capas(q * 3.1, 3, semilla + k) for k in (11, 12, 13)], -1)
    # Pegotes de masa: blandos, de varios tamaños y no en todas partes.
    d1, _ = celdas(doblado * 3.0, semilla + 2)
    bulto = (0.5 - d1) * 0.10
    e1, _ = celdas(doblado * 7.0, semilla + 3)
    zona = suave(-0.15, 0.3, ruido(q * 2.3, semilla + 14))
    grumo = np.maximum(0.55 - e1, 0) * 0.075 * zona
    c1, _ = celdas(doblado * 17.0, semilla + 15)
    miga = np.maximum(0.55 - c1, 0) * 0.030 * suave(-0.05, 0.3, ruido(q * 3.7, semilla + 16))
    rugoso = capas(q * 5.5, 5, semilla + 6, 0.60) * 0.038
    # Pocas grietas, de ancho variable.
    ancho = 0.018 + 0.035 * suave(-0.2, 0.4, ruido(q * 3, semilla + 17))
    linea = capas(q * 1.5, 4, semilla + 4, 0.5)
    grieta = np.exp(-(linea / ancho) ** 2) * suave(0.0, 0.3, ruido(q * 1.3, semilla + 5) + 0.12)
    surco = suave(0.55, 0.85, d1)
    d = grande + bulto + grumo + miga + rugoso - 0.075 * grieta - 0.02 * surco
    for centro, t, _ in incrustados:
        lejos = np.linalg.norm(base - centro.astype(F), axis=-1) / t
        d += 0.030 * np.exp(-((lejos - 1.25) / 0.35) ** 2) - 0.05 * np.exp(-(lejos / 0.95) ** 4)
    P = base + N * (d * fuera + 0.008 * ruido(q * 9, semilla + 8) * (1 - fuera))[..., None]
    P[..., 2] = np.maximum(P[..., 2], 0)
    hueco = np.clip(0.35 * surco + grieta, 0, 1)
    tueste = np.clip(0.44 + 3.6 * (d - grande * 0.4) + 0.7 * ruido(q * 2.2, semilla + 9), 0, 1)
    return P, hueco, tueste


def trozo(semilla, partes=5):
    """Pedazo irregular de caras casi planas, de radio 1."""
    azar = np.random.default_rng(semilla)
    n = 40
    a = np.linspace(-1, 1, n)
    lista, tri = [], []
    for eje in range(3):
        for signo in (-1, 1):
            u, v = np.meshgrid(a, a, indexing='ij')
            c = np.stack([u, v, np.full_like(u, signo)], -1)
            c = np.roll(c, eje, -1)
            inicio = len(lista) * n * n
            lista.append(c.reshape(-1, 3))
            i, j = np.meshgrid(np.arange(n - 1), np.arange(n - 1), indexing='ij')
            i, j = i.ravel(), j.ravel()
            q = np.stack([i * n + j, (i + 1) * n + j, (i + 1) * n + j + 1, i * n + j + 1], -1) + inicio
            tri.append(q if signo > 0 else q[:, ::-1])
    p = np.concatenate(lista)
    p /= np.linalg.norm(p, axis=1, keepdims=True)
    planos = azar.normal(size=(partes + 6, 3))
    planos /= np.linalg.norm(planos, axis=1, keepdims=True)
    lejos = 0.62 + 0.38 * azar.random(len(planos))
    corte = (np.maximum(p @ planos.T, 1e-3) / lejos) ** 14
    r = np.minimum(1.0, corte.sum(1) ** (-1 / 14))
    p = p * r[:, None]
    p *= 1 + 0.05 * ruido(p * 2.5, semilla)[:, None]
    return p.astype(F), np.concatenate(tri)


# ---------- lo que se derrite ----------
class Onza:
    """Una sola malla que va de pieza sólida a charco con chorretones."""

    def __init__(self, soporte, mitad, alto, alcance, gotas, relieve=None, grueso=0.048, giro=0.0, filas=250, columnas=1400, semilla=3):
        self.sup, self.grueso, self.radio = soporte, grueso, alcance
        azar = np.random.default_rng(semilla)
        self.rho = np.linspace(0.004, 1, filas).astype(F)[:, None]
        self.t = (np.arange(columnas) / columnas * TAU).astype(F)[None, :]
        rho, t = self.rho, self.t
        c, s = np.cos(t), np.sin(t)
        q = np.stack([c, s], -1) / ((np.abs(c) ** 9 + np.abs(s) ** 9) ** (1 / 9))[..., None]
        ax, ay = mitad
        bisel, talud = 0.022, 0.018
        cara, canto = 0.80, 0.87
        k = np.clip(rho / cara, 0, 1)
        vuelta = np.clip((rho - cara) / (canto - cara), 0, 1) * np.pi / 2
        pared = np.clip((rho - canto) / (1 - canto), 0, 1)
        extra = bisel * np.sin(vuelta) + talud * pared
        x = q[..., 0] * (k * (ax - bisel) + extra)
        y = q[..., 1] * (k * (ay - bisel) + extra)
        z = alto - bisel * (1 - np.cos(vuelta)) - pared * (alto - bisel)
        if relieve is not None:
            z = z + relieve(x, y) * (1 - suave(0, 1, vuelta)) * (rho <= canto)
        self.solido = np.stack([x, y, np.broadcast_to(z, x.shape)], -1).astype(F)
        self.lado = suave(-0.012, 0.012, x)
        cg, sg = np.cos(giro), np.sin(giro)
        xr, yr = x * cg - y * sg, x * sg + y * cg
        self.girado = np.stack([xr, yr, self.solido[..., 2]], -1)
        self.r0 = np.hypot(xr, yr)
        self.a0 = np.arctan2(yr, xr)
        # Charco: borde irregular y remolino que marmolea los dos chocolates.
        destino = t + giro
        fase = azar.random(6) * TAU
        self.fases = fase
        self.destino, self.fase = destino, fase[4]
        self.a0 = destino + (self.a0 - destino + np.pi) % TAU - np.pi
        # Gotas: ángulo, ancho y caída de cada una.
        paso = TAU / gotas['n']
        self.gotas = [((i * 5 % gotas['n']) * paso + (azar.random() - 0.5) * paso * 0.55 + gotas.get('desde', 0), gotas['ancho'] * (0.75 + 0.5 * azar.random()), gotas['cae'] * (0.55 + 0.6 * azar.random())) for i in range(gotas['n'])]
        if gotas.get('delante'):
            self.gotas = [(a, w, c * (1.0 + 0.35 * max(0, -np.sin(a)))) for a, w, c in self.gotas]
        # Remate por abajo para que la malla quede cerrada.
        self.fondo = np.linspace(1, 0.02, 8).astype(F)

    def alcance(self, t, avance):
        """Hasta dónde llega el charco en cada ángulo, y cuánto de gota hay ahí."""
        f = self.fases
        largo = self.radio * (1 + 0.055 * np.sin(2 * t + f[0]) + 0.045 * np.sin(3 * t + f[1]) + 0.03 * np.sin(5 * t + f[2]) + 0.015 * np.sin(9 * t + f[3]))
        bulbo = np.zeros_like(largo)
        for (a, w, cae), v in zip(self.gotas, avance):
            d = np.abs((t - a + np.pi) % TAU - np.pi)
            nucleo = np.sqrt(np.clip(1 - (d / w) ** 3, 0, 1))
            largo = largo + cae * v * nucleo + 0.10 * v * np.exp(-(d / (2.2 * w)) ** 2)
            bulbo = bulbo + v * nucleo
        return largo, bulbo

    def forma(self, melt, avance, caida=0.0, apoyo=None):
        """melt de 0 a 1 y avance de cada gota de 0 a 1. Devuelve la rejilla de puntos."""
        rho, t = self.rho, self.t
        solido = self.girado + np.array([0, 0, apoyo + caida], F)
        if melt <= 0:
            P = solido
        else:
            m = np.clip(melt * 1.45 - 0.45 * (1 - rho) ** 0.8, 0, 1)
            m = m * m * (3 - 2 * m)
            largo, bulbo = self.alcance(t, avance)
            # Dentro del charco todas las columnas avanzan igual; solo el borde se estira en las gotas.
            liso, _ = self.alcance(t, [])
            corte, dentro = 0.70, liso - 0.13
            s1 = np.where(rho < corte, rho / corte * dentro, dentro + (rho - corte) / (1 - corte) * (largo - dentro))
            falta = largo - s1
            # El remolino depende de la distancia al centro, no de la columna: así la malla no se pliega.
            u = np.clip(s1 / self.radio, 0, 1)
            a1 = self.destino + 1.15 * (1 - u) ** 1.6 + 0.09 * np.sin(u * 8 + self.fase) * (1 - u)
            e = 0.075
            menisco = np.sqrt(np.clip(1 - (1 - np.clip(falta / e, 0, 1)) ** 2, 0, 1))
            h1 = self.grueso * menisco * (1 + 0.12 * np.sin(5 * a1 + 7 * u) * suave(0.05, 0.45, u))
            h1 = h1 + 0.030 * np.clip(bulbo, 0, 1) * np.exp(-((falta - 0.055) / 0.055) ** 2) * menisco
            h1 = h1 * (1 - 0.35 * np.clip(bulbo, 0, 1) * suave(0.10, 0.25, falta) * suave(0, 0.1, s1 - self.radio))
            s0 = self.sup.arco_de(self.r0)
            sup0, _ = self.sup.en(s0, self.a0)
            h0 = solido[..., 2] - sup0[..., 2]
            s = s0 + (s1 - s0) * m
            a = self.a0 + (a1 - self.a0) * m
            S, N = self.sup.en(s, a)
            N = N * m[..., None] + np.array([0, 0, 1], F) * (1 - m[..., None])
            fluido = S + N * (h0 + (h1 - h0) * m)[..., None]
            pega = suave(0, 0.16, m)[..., None]
            P = solido * (1 - pega) + fluido * pega
        centro = P[-1].mean(0)
        base = P[-1][None] * self.fondo[:, None, None] + centro * (1 - self.fondo[:, None, None])
        base = base - np.array([0, 0, 0.02], F)
        return np.concatenate([P, base], 0)

    def dato(self, a):
        return np.concatenate([a, np.repeat(a[-1:], len(self.fondo), 0)], 0)


def nube_base(radio=0.40, alto=0.58, filas=300, columnas=900, semilla=21):
    """Nube de azúcar: cilindro blando. Devuelve puntos con la base en z = 0 y su tueste."""
    r, z = perfil(radio, alto, borde=0.27, arriba=0.42, abajo=0.36, filas=filas)
    P = girar(r, z, columnas)
    N = normales(P)
    q = P * 2.4
    P = P + N * (0.030 * ruido(q, semilla) + 0.010 * ruido(q * 2.6, semilla + 1) + 0.0025 * ruido(q * 9, semilla + 2))[..., None]
    P[..., 2] = np.maximum(P[..., 2], 0)
    arriba = suave(0.35, 1.0, P[..., 2] / alto)
    tueste = np.clip(arriba * (0.62 + 1.5 * ruido(q * 1.5, semilla + 3) + 0.6 * ruido(q * 4, semilla + 4)) + 0.25 * suave(0.7, 1, np.linalg.norm(P[..., :2], axis=-1) / radio) * arriba, 0, 1)
    return P, tueste
