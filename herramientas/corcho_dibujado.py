#!/usr/bin/env python3
"""Genera los corchos «dibujados» del área de Fijadas (v0.8.6): src/corcho-motitas.webp, -trocitos.webp y -tinta.webp.

Formas planas, como una ilustración (sin fotos ni licencias), que se repiten sin costura. Reemplazan en espíritu a los
puntitos en filas de la v0.7.8. Pide numpy, scipy y Pillow. No corre en el CI: se usa solo para cambiar un dibujo.

  python3 herramientas/corcho_dibujado.py                 # los tres, en src/
  python3 herramientas/corcho_dibujado.py tinta /tmp      # uno solo, en otra carpeta (deja también el .png)

- motitas: manchitas sueltas de varios tonos, repartidas parejo pero sin filas.
- trocitos: recortes casi del mismo tono que encajan entre sí, con una junta fina y despareja.
- tinta: trocitos sueltos con contorno a mano y el color corrido 1 px, como una lámina impresa. Los contornos no se
  tocan entre sí: si se tocan, parecen grietas de tierra seca.
La semilla de cada uno se eligió entre 16 con corcho.repeticion(): la que deja menos manchas que delaten la repetición.
"""
import os
import sys

import numpy as np
from PIL import Image, ImageDraw

from corcho import LADO, repartir, rgb, ruido, suave, tirar_granos

ESCALA = 4            # se dibuja a 4x y se reduce (bordes suaves)
N = LADO * ESCALA
PX = 2 * ESCALA       # un píxel de pantalla (la imagen de 768 se muestra a 384)
CALIDAD = 82


def color(h):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


def mancha(rng, radio, estira=1.35, aspero=.16, puntos=40):
    """Contorno irregular, como hecho a mano. Con pocos puntos queda con vértices, como una astilla."""
    t = np.linspace(0, 2 * np.pi, puntos, endpoint=False)
    k = np.ones(puntos)
    for h in (2, 3, 4, 5):
        k += rng.normal(0, aspero / h ** .6) * np.cos(h * t + rng.uniform(0, 2 * np.pi))
    k = np.clip(k, .45, 1.6)
    e = np.sqrt(rng.uniform(1, estira ** 2))
    return girar(radio * k * np.cos(t) * e, radio * k * np.sin(t) / e, rng.uniform(0, np.pi))


def trazo(rng, largo, ancho, curva):
    """Pincelada corta y curva, gruesa en el medio y fina en las puntas."""
    s = np.linspace(-1, 1, 18)
    a = rng.uniform(0, 2 * np.pi)
    x, y = s * largo / 2, curva * largo * (1 - s ** 2) * .5
    w = ancho / 2 * np.clip(1 - np.abs(s) ** 2.6 * rng.uniform(.55, .95), .12, 1)
    dx, dy = np.gradient(x), np.gradient(y)
    m = np.hypot(dx, dy)
    nx, ny = -dy / m, dx / m
    return girar(np.concatenate([x + nx * w, (x - nx * w)[::-1]]), np.concatenate([y + ny * w, (y - ny * w)[::-1]]), a)


def girar(x, y, a):
    return np.stack([x * np.cos(a) - y * np.sin(a), x * np.sin(a) + y * np.cos(a)], 1)


def pintar(d, p, c):
    """Dibuja la figura y, si cruza un borde, también del otro lado (para que se repita sin costura)."""
    lo, hi = p.min(0), p.max(0)
    for ox in (-N, 0, N):
        for oy in (-N, 0, N):
            if lo[0] + ox < N and hi[0] + ox > 0 and lo[1] + oy < N and hi[1] + oy > 0:
                d.polygon([(float(x + ox), float(y + oy)) for x, y in p], fill=c)


def celdas(semilla, radio, rmin, rmax, disp, estira, aspero):
    """Reparto del plano en trocitos (como en corcho.py), a 4 píxeles por píxel de pantalla. borde: distancia a la junta."""
    n = LADO * 2
    rng = np.random.default_rng(semilla)
    e = radio * 4
    puntos, radios = tirar_granos(n, rng, e, rmin * 4, rmax * 4, 1.0, disp)
    dx, dy = (ruido(n, rng, e * .55) * e * aspero + ruido(n, rng, e * .20) * e * aspero * .45 for _ in range(2))
    g, d1, d2, _, _ = repartir(n, rng, puntos, radios, dx, dy, estira, 10)
    return n, rng, e, puntos, radios, g, ((d2 - d1) / 4).astype(np.float32)


def lienzo(col):
    im = Image.fromarray((np.clip(col, 0, 1) * 255 + .5).astype(np.uint8)).resize((N, N), Image.BICUBIC)
    return im, ImageDraw.Draw(im)


def motitas(semilla=7):
    rng = np.random.default_rng(semilla)
    im = Image.new('RGB', (N, N), color('#d2a067'))
    d = ImageDraw.Draw(im)
    # Parches grandes, apenas más claros u oscuros que el fondo
    for (x, y), r in zip(*tirar_granos(N, rng, 9.5 * PX, 6 * PX, 15 * PX, .62, .3)):
        pintar(d, mancha(rng, r * .92, 1.5, .20) + (x, y), color(rng.choice(['#cb975d', '#d8a970', '#cf9c62', '#dbae77'])))
    # Motas: medias, oscuras, claras y puntitos
    for (x, y), r in zip(*tirar_granos(N, rng, 3.9 * PX, 3.0 * PX, 6.2 * PX, .74, .25)):
        t = rng.random()
        if t < .34:
            c, k = rng.choice(['#b57d47', '#bd864f', '#ad7540']), rng.uniform(.42, .78)
        elif t < .56:
            c, k = rng.choice(['#7c4c28', '#6d4122', '#8a5730']), rng.uniform(.26, .56)
        elif t < .80:
            c, k = rng.choice(['#edcb98', '#e6c08a', '#f2d5a8']), rng.uniform(.34, .64)
        elif t < .93:
            c, k = rng.choice(['#9a6537', '#a36d3d']), rng.uniform(.16, .3)
        else:
            continue
        pintar(d, mancha(rng, r * k, 1.7, .22) + (x, y), color(c))
    return im


def trocitos(semilla=8):
    _, rng, e, puntos, radios, g, borde = celdas(semilla, 5.4, 2.2, 11, .48, .55, .19)
    n, m = len(g), len(puntos)
    tonos = np.array([rgb(c) for c in ['#e8c591', '#ddb47d', '#d5a86f', '#cc9c61', '#c08e54', '#a87343', '#80512e']])
    k = rng.choice(len(tonos), m, p=[.08, .21, .29, .23, .115, .05, .025])
    k[(k >= 5) & (radios > np.quantile(radios, .55))] = 3  # oscuros, solo los chicos: los grandes delatan la repetición
    col = tonos[k][g]
    f = np.clip(.55 + .55 * ruido(n, rng, e * 1.3), 0, 1.25)  # la junta se afina y a veces desaparece
    w = .30 + .62 * f
    linea = ((1 - suave(w - .32, w + .32, borde)) * np.clip(f * 1.7, 0, 1))[..., None]
    im, d = lienzo(col * (1 - linea) + rgb('#a06a39') * linea)
    for (x, y), _ in zip(*tirar_granos(N, rng, 6.4 * PX, 5 * PX, 10 * PX, .62, .25)):  # migas
        t = rng.random()
        if t < .52:
            pintar(d, mancha(rng, rng.uniform(.6, 1.45) * PX, 1.9, .26, 14) + (x, y), color(rng.choice(['#7a4a27', '#6b4122', '#8b5932'])))
        elif t < .72:
            pintar(d, mancha(rng, rng.uniform(.6, 1.3) * PX, 1.7, .24, 14) + (x, y), color(rng.choice(['#f0d3a3', '#ebca97'])))
    return im


def tinta(semilla=16):
    n, rng, e, puntos, radios, g, borde = celdas(semilla, 6.0, 2.6, 11.5, .46, .60, .17)
    m = len(puntos)
    fondo = np.array([rgb(c) for c in ['#d8a96f', '#dfb47c', '#d0a066', '#d8a96f']])
    tonos = np.array([rgb(c) for c in ['#ecca97', '#e3ba82', '#cc985c', '#b98048', '#8a5932']])
    con = np.zeros(m, bool)  # cuáles llevan contorno: al azar y sin que se toquen
    for i in rng.permutation(m):
        if rng.random() > .80:
            continue
        dd = np.abs(puntos - puntos[i])
        dd = np.minimum(dd, n - dd)
        cerca = np.hypot(dd[:, 0], dd[:, 1]) < (radios + radios[i]) * 1.12
        if not (con & cerca).any():
            con[i] = True
    k = rng.choice(len(tonos), m, p=[.24, .29, .26, .16, .05])
    k[(k == 4) & (radios > np.quantile(radios, .5))] = 3
    k[(k == 3) & (radios > np.quantile(radios, .72))] = 2
    col = fondo[rng.integers(0, 4, m)][g]
    corrido = (4, 5)  # el color, 1 px corrido respecto del contorno
    g2, b2 = np.roll(g, corrido, (0, 1)), np.roll(borde, corrido, (0, 1))
    col = np.where((con[g2] & (b2 > 1.5))[..., None], tonos[k][g2], col)
    w = .34 + .17 * np.clip(ruido(n, rng, e * .8), -1.4, 2.0)
    linea = (con[g] * (1 - suave(w - .22, w + .22, np.abs(borde - 1.35) * .5)))[..., None]
    im, d = lienzo(col * (1 - linea) + rgb('#744526') * linea)
    for (x, y), _ in zip(*tirar_granos(N, rng, 4.7 * PX, 3.8 * PX, 8 * PX, .70, .25)):
        if con[g][int(y / 2) % n, int(x / 2) % n]:
            continue  # solo entre los trocitos: puntos y rayitas
        t = rng.random()
        if t < .50:
            pintar(d, mancha(rng, rng.uniform(.5, 1.15) * PX, 1.7, .22, 14) + (x, y), color(rng.choice(['#744526', '#85532f'])))
        elif t < .72:
            pintar(d, mancha(rng, rng.uniform(.6, 1.2) * PX, 1.6, .22, 14) + (x, y), color('#eecb99'))
        elif t < .88:
            pintar(d, trazo(rng, rng.uniform(3, 5) * PX, .9 * PX, rng.uniform(-.35, .35)) + (x, y), color('#8c5a33'))
    return im


DIBUJOS = {'motitas': motitas, 'trocitos': trocitos, 'tinta': tinta}

if __name__ == '__main__':
    raiz = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    cuales = [k for k in DIBUJOS if k in sys.argv[1:]] or list(DIBUJOS)
    otras = [x for x in sys.argv[1:] if x not in DIBUJOS]
    destino = otras[0] if otras else os.path.join(raiz, 'src')
    for nombre in cuales:
        img = DIBUJOS[nombre]().resize((LADO, LADO), Image.LANCZOS)
        ruta = os.path.join(destino, f'corcho-{nombre}.webp')
        img.save(ruta, quality=CALIDAD, method=6)
        if otras:
            img.save(ruta.replace('.webp', '.png'))
        print(f'{nombre}: {os.path.getsize(ruta) / 1024:.0f} KB, color medio #%02x%02x%02x' % tuple(int(v + .5) for v in np.asarray(img).reshape(-1, 3).mean(0)))
