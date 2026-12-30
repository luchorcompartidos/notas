#!/usr/bin/env python3
"""Genera las texturas de corcho del área de Fijadas (v0.8.5): src/corcho-fino.webp, -medio.webp y -grueso.webp.

Son imágenes propias, dibujadas por código (sin fotos ni licencias), y se repiten sin costura porque todo el ruido y el
reparto de los granos son periódicos. Pide numpy, scipy y Pillow. No corre en el CI: se usa solo para cambiar la textura.

  python3 herramientas/corcho.py               # las tres, en src/
  python3 herramientas/corcho.py medio /tmp    # una sola, en otra carpeta (deja también el .png)

Cómo se arma: granos de tamaños distintos tirados al azar (Voronoi con peso y granos alargados), bordes deformados, un
tono por grano, vetas y poros adentro, migas de corteza en las juntas y relieve con la luz desde arriba a la izquierda
(la misma de las chinches). `calma` baja el contraste general para que el fondo no compita con las notas.
"""
import os
import sys

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree

LADO = 768        # píxeles de la imagen; en styles.css se muestra a 384 px (doble resolución para el celular)
SOBRE = 2         # se dibuja al doble y se reduce (bordes suaves)
CALIDAD = 66      # webp: con esta trama no se notan los defectos de compresión
PALETA = ['#e3c08d', '#d8ae78', '#c99a63', '#ab7644', '#7f4e2b', '#50301a']  # de claro a oscuro
PROMEDIO = '#cda170'  # color medio; es también el background-color de respaldo en styles.css

RECETAS = {
    # radio medio, mínimo y máximo de los granos en píxeles de la imagen (la mitad en pantalla)
    'fino': dict(semilla=9, rmed=5.4, rmin=2.2, rmax=14, contraste=.62, junta=.20, poros=.045, oscuros=.050, relieve=.75, migas=.42, rmiga=.36, calma=.80),
    'medio': dict(semilla=7, rmed=8.6, rmin=3.0, rmax=22, contraste=.72, junta=.26, poros=.036, oscuros=.045, relieve=.85, migas=.46, rmiga=.27, calma=.82),
    'grueso': dict(semilla=12, rmed=13., rmin=4.0, rmax=32, contraste=.80, junta=.32, poros=.030, oscuros=.045, relieve=.95, migas=.50, rmiga=.22, calma=.82),
}


def rgb(h):
    return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float) / 255


def ruido(n, rng, largo, ancho=None, angulo=0.0):
    """Ruido periódico suave: `largo` píxeles a lo largo de `angulo` y `ancho` a través. Media 0, desvío 1."""
    ancho = largo if ancho is None else ancho
    f = np.fft.fftfreq(n)
    fx, fy = np.meshgrid(f, f)
    c, s = np.cos(angulo), np.sin(angulo)
    filtro = np.exp(-2 * np.pi ** 2 * (((fx * c + fy * s) * largo) ** 2 + ((-fx * s + fy * c) * ancho) ** 2))
    r = np.fft.ifft2(np.fft.fft2(rng.standard_normal((n, n))) * filtro).real
    return ((r - r.mean()) / r.std()).astype(np.float32)


def suave(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def tirar_granos(n, rng, rmed, rmin, rmax, cubre, disp=.50):
    """Círculos de radios distintos al azar, de mayor a menor, casi sin encimarse (el borde da la vuelta)."""
    area, radios = 0.0, []
    while area < cubre * n * n:
        r = float(np.clip(np.exp(rng.normal(np.log(rmed), disp)), rmin, rmax))
        radios.append(r)
        area += np.pi * r * r
    g = max(1, int(n // (rmax * 2)))
    celda = n / g
    grilla = [[[] for _ in range(g)] for _ in range(g)]
    puntos, usados = [], []
    for r in sorted(radios, reverse=True):
        for _ in range(40):
            x, y = rng.random(2) * n
            gx, gy = int(x // celda) % g, int(y // celda) % g
            cerca = (j for ix in (-1, 0, 1) for iy in (-1, 0, 1) for j in grilla[(gx + ix) % g][(gy + iy) % g])
            if all(_dist2(puntos[j], x, y, n) >= (.80 * (usados[j] + r)) ** 2 for j in cerca):
                grilla[gx][gy].append(len(puntos))
                puntos.append((x, y))
                usados.append(r)
                break
    return np.array(puntos), np.array(usados)


def _dist2(p, x, y, n):
    dx, dy = abs(p[0] - x), abs(p[1] - y)
    dx, dy = min(dx, n - dx), min(dy, n - dy)
    return dx * dx + dy * dy


def repartir(n, rng, puntos, radios, dx, dy, estira, vecinos):
    """Para cada píxel: el grano que lo ocupa, su distancia (negativa = adentro) y la del segundo (Voronoi con peso)."""
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)
    q = np.stack([(xx + dx) % n, (yy + dy) % n], -1).reshape(-1, 2)
    _, idx = cKDTree(puntos, boxsize=n).query(q, k=vecinos, workers=-1)
    ang = rng.uniform(0, np.pi, len(puntos))
    est = np.exp(rng.uniform(0, estira, len(puntos)))
    vx = (q[:, None, 0] - puntos[idx, 0] + n / 2) % n - n / 2
    vy = (q[:, None, 1] - puntos[idx, 1] + n / 2) % n - n / 2
    c, s = np.cos(ang)[idx], np.sin(ang)[idx]
    d = np.hypot((vx * c + vy * s) / est[idx], (-vx * s + vy * c) * est[idx] ** .8) - radios[idx]
    orden = np.argsort(d, 1)[:, :2]
    d12 = np.take_along_axis(d, orden, 1)
    dueno = np.take_along_axis(idx, orden[:, :1], 1)[:, 0]
    return dueno.reshape(n, n), d12[:, 0].reshape(n, n), d12[:, 1].reshape(n, n), xx, yy


def corcho(semilla, rmed, rmin, rmax, contraste, junta, poros, oscuros, relieve, migas, rmiga, calma, claros=.03):
    n = LADO * SOBRE
    rng = np.random.default_rng(semilla)
    e = rmed * SOBRE  # escala: el radio medio de un grano
    puntos, radios = tirar_granos(n, rng, e, rmin * SOBRE, rmax * SOBRE, 1.02)
    m = len(puntos)
    dx, dy = (sum(ruido(n, rng, e * a) * e * b for a, b in ((.55, .20), (.20, .085), (.07, .035))) for _ in range(2))
    g, d1, d2, xx, yy = repartir(n, rng, puntos, radios, dx, dy, .42, 10)
    borde = ((d2 - d1) / SOBRE).astype(np.float32)  # ~ el doble de la distancia a la junta, en píxeles finales

    # Tono de cada grano (0 claro, 1 oscuro): casi todos parecidos; pocos claros, y oscuros solo entre los chicos
    tono = np.clip(rng.normal(.50, .115 * contraste, m), .12, .9)
    s = rng.random(m)
    osc = (s < oscuros) & (radios < np.quantile(radios, .72))
    tono[osc] = rng.uniform(.90, 1.12, osc.sum())
    med = (s > .5) & (s < .5 + oscuros * 1.6)
    tono[med] = rng.uniform(.66, .82, med.sum())
    cla = s > 1 - claros
    tono[cla] = rng.uniform(.17, .32, cla.sum())

    # Adentro del grano: vetas en una dirección propia, un degradé y grano fino
    veta = np.zeros((n, n), np.float32)
    banco = rng.integers(0, 10, m)[g]
    for j in range(10):
        veta = np.where(banco == j, ruido(n, rng, e * .55, e * .06, np.pi * j / 10), veta)
    a = rng.uniform(0, 2 * np.pi, m)
    ddx = (xx - puntos[g, 0] + n / 2) % n - n / 2
    ddy = (yy - puntos[g, 1] + n / 2) % n - n / 2
    degrade = (ddx * np.cos(a)[g] + ddy * np.sin(a)[g]) / radios[g] * rng.uniform(0, .07, m)[g]
    fino = ruido(n, rng, .55 * SOBRE)
    mancha = ruido(n, rng, e * .28)
    t = tono[g] + veta * .050 * rng.uniform(.25, 1, m)[g] * contraste + degrade + fino * .022 + mancha * .030 * contraste + ruido(n, rng, n * .11) * .018

    # Juntas: finas y de fuerza despareja; donde son débiles, los tonos vecinos se mezclan
    fuerza = np.clip(.52 + .42 * ruido(n, rng, e * .9), 0, 1.15)
    w = np.exp(-(borde / (rmed * .30)) ** 2) * np.clip(1.05 - fuerza, 0, 1) * .55
    t = t * (1 - w) + gaussian_filter(t.astype(np.float32), e * .16, mode='wrap') * w
    t = t + junta * fuerza * (np.exp(-(borde / 1.15) ** 2) + .20 * np.exp(-(borde / 3.6) ** 2))

    # Migas: restos de corteza y polvo, sobre todo en las juntas
    p2, r2 = tirar_granos(n, rng, e * rmiga, e * rmiga * .4, e * rmiga * 2.4, .85, .45)
    ex, ey = (d * .8 + ruido(n, rng, e * .05) * e * .05 for d in (dx, dy))
    g2, f1, _, _, _ = repartir(n, rng, p2, r2, ex, ey, .75, 6)
    en_junta = borde[p2[:, 1].astype(int) % n, p2[:, 0].astype(int) % n] < .35 * rmed
    se_ve = rng.random(len(p2)) < migas * np.where(en_junta, 1, .16)
    tono2 = np.where(rng.random(len(p2)) < .62, rng.uniform(.74, 1.12, len(p2)), rng.uniform(.18, .6, len(p2)))
    miga = se_ve[g2] * suave(-.15, .55, -f1 / SOBRE)
    t = t * (1 - miga) + (tono2[g2] + veta * .03 + fino * .02) * miga

    # Poros: manchitas oscuras alargadas
    p = np.maximum(np.maximum(ruido(n, rng, e * .20, e * .07, .5), ruido(n, rng, e * .17, e * .06, 1.9)), ruido(n, rng, e * .11))
    u = np.quantile(p, 1 - poros)
    poro = suave(u - .10, u + .40, p)
    t = t + poro * .40

    paleta = np.array([rgb(c) for c in PALETA])
    color = np.stack([np.interp(t, np.linspace(0, 1.12, len(paleta)), paleta[:, c]) for c in range(3)], -1)
    color = color * (1 + rng.normal(0, .012, m)[g][..., None] * np.array([1, .1, -1]))  # unos más rojizos, otros más amarillos

    # Relieve: los granos sobresalen y los poros se hunden
    alto = (1 - np.exp(-(borde / 2.6) ** 2)) * rng.uniform(.5, 1, m)[g] - poro * .9 + mancha * .10 + fino * .05 + miga * .35
    alto = gaussian_filter(alto.astype(np.float32), .55 * SOBRE, mode='wrap')
    luz = ((np.roll(alto, -1, 1) - np.roll(alto, 1, 1)) * .55 + (np.roll(alto, -1, 0) - np.roll(alto, 1, 0)) * .83) * SOBRE
    color = np.clip(color * (1 + np.clip(luz, -1.1, 1.1)[..., None] * .150 * relieve), 0, 1)

    # Reducir al tamaño final, llevar al color medio y bajar el contraste (en luz lineal)
    lin = (color ** 2.2).reshape(LADO, SOBRE, LADO, SOBRE, 3).mean((1, 3))
    for _ in range(4):
        lin = np.clip(lin * (rgb(PROMEDIO) ** 2.2 / lin.mean((0, 1))), 0, 1)
    medio = lin.mean((0, 1))
    lin = np.clip(medio + (lin - medio) * calma, 0, 1)
    return (lin ** (1 / 2.2) * 255 + .5).astype(np.uint8)


def repeticion(img, rmed):
    """Cuánto resalta la mancha más llamativa: es lo que delata que la imagen se repite (menos es mejor)."""
    gris = img.astype(float).mean(-1)
    total = 0
    for s in (rmed * .9, rmed * 2.2):
        b = gaussian_filter(gris, s, mode='wrap')
        total += (b.max() - b.mean()) + (b.mean() - b.min())
    return total


if __name__ == '__main__':
    raiz = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    cuales = [k for k in RECETAS if k in sys.argv[1:]] or list(RECETAS)
    otras = [x for x in sys.argv[1:] if x not in RECETAS]
    destino = otras[0] if otras else os.path.join(raiz, 'src')
    for k in cuales:
        img = corcho(**RECETAS[k])
        ruta = os.path.join(destino, f'corcho-{k}.webp')
        Image.fromarray(img).save(ruta, quality=CALIDAD, method=6)
        if otras:
            Image.fromarray(img).save(ruta.replace('.webp', '.png'))
        prom = '#%02x%02x%02x' % tuple(int(v + .5) for v in img.reshape(-1, 3).mean(0))
        print(f'{k}: {os.path.getsize(ruta) / 1024:.0f} KB, color medio {prom}, repetición {repeticion(img, RECETAS[k]["rmed"]):.0f}')
