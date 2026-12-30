"""Relieve de la onza (dos piezas con MIGA en cada una). Se ejecuta con Python normal y deja relieve.npy."""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ANCHO, ALTO = 1.16, 0.60  # la onza, en radios de galleta
E = 1000

w, h = int(ANCHO * E), int(ALTO * E)
marco = Image.new('L', (w, h), 0)
d = ImageDraw.Draw(marco)
for i in range(2):
    x = i * w // 2
    d.rounded_rectangle((x + 34, 34, x + w // 2 - 34, h - 34), 40, fill=255)
letras = Image.new('L', (w, h), 0)
d = ImageDraw.Draw(letras)
fuente = ImageFont.truetype('ariblk.ttf', 138)
AIRE = 16  # separación extra para que las letras no se peguen al derretirse
for i in range(2):
    anchos = [d.textlength(letra, font=fuente) for letra in 'MIGA']
    x = w / 4 + i * w / 2 - (sum(anchos) + 3 * AIRE) / 2
    for letra, tam in zip('MIGA', anchos):
        d.text((x, h // 2 - 8), letra, font=fuente, fill=255, anchor='lm')
        x += tam + AIRE


def borroso(img, r):
    return np.asarray(img.filter(ImageFilter.GaussianBlur(r)), np.float32) / 255


mapa = -0.020 * borroso(marco, 9) + 0.036 * borroso(letras, 4)
x = np.abs(np.arange(w) - w / 2) / E
mapa -= 0.055 * np.exp(-((x / 0.018) ** 2))[None, :]
np.save(Path(__file__).with_name('relieve.npy'), mapa[::-1].astype(np.float32))
print('relieve', mapa.shape, mapa.min(), mapa.max())
