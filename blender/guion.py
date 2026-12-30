"""Guion de la secuencia: qué pasa en cada fotograma. Solo números, sin Blender."""
import math

FPS = 30
FOTOGRAMAS = 425
ANCHO, ALTO = 1920, 1080

# (fotograma en que empieza a moverse, grados sobre el horizonte)
CAMARA = [(1, 90), (10, 39), (150, 33), (245, 27), (330, 22)]
CAMARA_DURA = 36  # 1,2 s

CAIDA = 17
CHOCOLATE_CAE = 62
CHOCOLATE_FUNDE = (94, 150)
CHORRETONES = 9
CHORRETON_RETRASO = 4.5  # 0,15 s
CHORRETON_DURA = 40
CHORRETON_EMPIEZA = 122
NUBE_CAE = 205
NUBE_FUNDE = (250, 298)
CARAMELO_CAE = 305
CARAMELO_FUNDE = (324, 366)
CARAMELO_GOTAS = (338, 34)
TAPA_CAE = 376


def limitar(v, a=0.0, b=1.0):
    return max(a, min(b, v))


def suave(a, b, v):
    t = limitar((v - a) / (b - a))
    return t * t * (3 - 2 * t)


def power2_out(t):
    """La misma curva que `power2.out` de GSAP."""
    return 1 - (1 - t) ** 3


def elevacion(f):
    grados = CAMARA[0][1]
    for inicio, destino in CAMARA[1:]:
        grados += (destino - grados) * power2_out(limitar((f - inicio) / CAMARA_DURA))
    return grados


def altura(f, inicio):
    """altura = 4.6 × (1 − t^1.9), con t de 0 a 1 en 17 fotogramas."""
    t = limitar((f - inicio) / CAIDA)
    return 4.6 * (1 - t ** 1.9)


def visible(f, inicio):
    return f >= inicio


def _tramos(x, puntos):
    for (x0, y0), (x1, y1) in zip(puntos, puntos[1:]):
        if x <= x1:
            return y0 + (y1 - y0) * suave(x0, x1, x)
    return puntos[-1][1]


def nube(f):
    """(ancho, alto) de la nube respecto a su tamaño normal."""
    toca = NUBE_CAE + CAIDA
    alto = _tramos(f, [(toca, 1), (toca + 4, 0.73), (toca + 10, 1.08), (toca + 16, 0.97), (toca + 21, 1)])
    ancho = 1 + (1 - alto) * 0.6
    m = suave(*NUBE_FUNDE, f)
    return ancho + (1.6 - ancho) * m, alto + (0.47 - alto) * m, m


def chocolate(f):
    return limitar((f - CHOCOLATE_FUNDE[0]) / (CHOCOLATE_FUNDE[1] - CHOCOLATE_FUNDE[0]))


def caramelo(f):
    return limitar((f - CARAMELO_FUNDE[0]) / (CARAMELO_FUNDE[1] - CARAMELO_FUNDE[0]))


def chorreton(f, i, empieza=CHORRETON_EMPIEZA, dura=CHORRETON_DURA):
    """Avance de 0 a 1 del chorretón i; cada uno sale 0,15 s después del anterior."""
    t = limitar((f - empieza - i * CHORRETON_RETRASO) / dura)
    return 1 - (1 - t) ** 2.2


def prensa(f):
    """Cuánto aplasta la tapa todo lo que tiene debajo."""
    toca = TAPA_CAE + CAIDA
    return _tramos(f, [(toca, 1), (toca + 4, 0.74), (toca + 11, 0.90), (toca + 18, 0.84), (toca + 24, 0.86)])


def estado(f):
    """Todo lo que decide un fotograma. Dos fotogramas con el mismo estado son la misma imagen."""
    partes = [elevacion(f)]
    if visible(f, CHOCOLATE_CAE):
        partes += [altura(f, CHOCOLATE_CAE), chocolate(f), *(chorreton(f, i) for i in range(CHORRETONES))]
    if visible(f, NUBE_CAE):
        partes += [altura(f, NUBE_CAE), *nube(f)]
    if visible(f, CARAMELO_CAE):
        partes += [altura(f, CARAMELO_CAE), caramelo(f), *(chorreton(f, i, *CARAMELO_GOTAS) for i in range(6))]
    if visible(f, TAPA_CAE):
        partes += [altura(f, TAPA_CAE), prensa(f)]
    return tuple(round(v, 6) for v in partes)


if __name__ == '__main__':
    assert elevacion(1) == 90
    for (inicio, grados) in CAMARA[1:]:
        assert abs(elevacion(inicio + CAMARA_DURA) - grados) < 1e-9
    assert altura(NUBE_CAE, NUBE_CAE) == 4.6 and altura(NUBE_CAE + 17, NUBE_CAE) == 0
    toca = NUBE_CAE + CAIDA
    altos = [nube(f)[1] for f in range(toca, NUBE_FUNDE[0])]
    assert abs(min(altos) - 0.73) < 1e-9 and abs(max(altos) - 1.08) < 1e-9
    assert [round(v, 6) for v in nube(NUBE_FUNDE[1])] == [1.6, 0.47, 1]
    assert chorreton(CHORRETON_EMPIEZA + 8 * 4.5, 8) == 0 and chorreton(CHORRETON_EMPIEZA + 8 * 4.5 + 40, 8) == 1
    print('guion correcto;', len({estado(f) for f in range(1, FOTOGRAMAS + 1)}), 'imágenes distintas')
