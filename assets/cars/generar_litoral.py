"""Genera la geometría y materiales del sedán Litoral GT con NumPy.

Las medidas se expresan en metros. X positivo apunta al frente, Y hacia
arriba y Z hacia el costado. Cada superficie se agrega al lote del material
correspondiente. Cerca y lejos se exportan en la misma escena glTF.
"""
from pathlib import Path
import struct
import json
import numpy as np
from math import sin, cos, pi, sqrt

V = np.array
doc = dict(asset=dict(version='2.0', generator='Ecojuego · Litoral GT', copyright='Ecojuego'), scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], materials=[], accessors=[], bufferViews=[], buffers=[])
buf = bytearray()


def acc(a, idx=False):
    """Agrega un atributo o índices a la sección BIN. Alineación de cuatro bytes."""
    a = np.asarray(a, dtype='<u2' if idx else '<f4')
    view = dict(buffer=0, byteOffset=len(buf), byteLength=a.nbytes, target=34963 if idx else 34962)
    buf.extend(a.tobytes())
    while len(buf) % 4:
        buf.append(0)
    doc['bufferViews'].append(view)
    d = dict(bufferView=len(doc['bufferViews']) - 1, componentType=5123 if idx else 5126, count=len(a), type='SCALAR' if idx else 'VEC3', min=a.min(axis=0).reshape(-1).tolist(), max=a.max(axis=0).reshape(-1).tolist())
    doc['accessors'].append(d)
    return len(doc['accessors']) - 1

# Materiales PBR exportados.
for key, metal, rough, alpha in [
    ('Paint', 0.12, 0.36, 1), ('Trim', 0.06, 0.67, 1), ('Alloy', 0.74, 0.29, 1),
    ('Glass', 0, 0.14, 0.46), ('Lights', 0.22, 0.19, 1), ('Far', 0.17, 0.42, 1),
    ('Tyre', 0, 0.89, 1), ('PaintFar', 0.17, 0.33, 1),
]:
    d = dict(name=key, doubleSided=True, pbrMetallicRoughness=dict(metallicFactor=metal, roughnessFactor=rough, baseColorFactor=[1, 1, 1, alpha]))
    if alpha < 1:
        d['alphaMode'] = 'BLEND'
    if key == 'Paint':
        d['extensions'] = dict(KHR_materials_clearcoat=dict(clearcoatFactor=0.62, clearcoatRoughnessFactor=0.24))
        doc['extensionsUsed'] = ['KHR_materials_clearcoat']
    doc['materials'].append(d)
P, T, A, G, L = range(5)
FAR, RUBBER, PAINT_FAR = 5, 6, 7
black = 0x111519
tyre = 0x222426
chrome = 0x9ca2a8
smoke = 0x1d2b35
red = 0xbe0c12
white = 0xc6c9cd


def lin(c):
    return (V([c >> 16, c >> 8 & 255, c & 255]) / 255.0) ** 2.2


def grid(mat, c, pts, out=None, wrap=False):
    """Triangula una grilla. Para perfiles cerrados se promedian las normales de la costura."""
    if far:
        mat = PAINT_FAR if mat == P else FAR
    parts = groups.setdefault(mat, [[], [], [], [], 0])
    pts = V(pts, dtype=float)
    u, v, _ = pts.shape
    idx = np.arange(u * v).reshape(u, v)
    faces = np.stack([idx[:-1, :-1], idx[1:, :-1], idx[1:, 1:], idx[:-1, 1:]], -1).reshape(-1, 4)
    faces = faces[:, [0, 1, 2, 0, 2, 3]].reshape(-1, 3)
    p = pts.reshape(-1, 3)
    a, b, d = p[faces].transpose(1, 0, 2)
    n = np.cross(b - a, d - a)
    if out is not None and (n @ V(out)).sum() < 0:
        faces = faces[:, ::-1]
        n = -n
    norms = np.zeros_like(p)
    for k in range(3):
        np.add.at(norms, faces[:, k], n)
    if wrap:
        norms[idx[0]] = norms[idx[-1]] = norms[idx[0]] + norms[idx[-1]]
    lengths = np.linalg.norm(norms, axis=1)
    norms[lengths < 1e-14] = [0, 1, 0]
    norms /= np.linalg.norm(norms, axis=1)[:, None]
    parts[0].append(p)
    parts[1].append(norms)
    color = np.tile(lin(c), (len(p), 1))
    if mat in (P, PAINT_FAR):
        x, y, z = p.T
        # Salpicaduras de barro en el tercio bajo de puertas y paragolpes.
        # Las coordenadas del modelo mantienen el desgaste continuo entre piezas.
        dirt = np.clip((0.64 - y) / 0.48, 0, 1) ** 1.65
        wheel_zone = np.exp(-((np.abs(x) - 1.35) / 0.64) ** 2)
        mottling = 0.52 + 0.27 * np.sin(x * 9.1 + z * 4.7) * np.sin(x * 3.3 + y * 13.2)
        coverage = (dirt * (0.43 + wheel_zone * 0.57) * mottling * 0.58)[:, None]
        color = color * (1 - coverage) + lin(0x77695b) * coverage
    parts[2].append(color)
    parts[3].append(faces.flatten() + parts[4])
    parts[4] += len(p)


def tube(m, c, points, r, n=6):
    if far:
        n = 3
    p = V(points)
    d = np.gradient(p, axis=0)
    d = d / np.linalg.norm(d, axis=1)[:, None]
    ref = V([1.0, 0.0, 0.0]) if abs(d[0, 0]) < 0.7 else V([0.0, 1.0, 0.0])
    axes = []
    for t in d:
        ref = ref - t * (t @ ref)
        ref /= np.linalg.norm(ref)
        axes.append(ref)
    a = V(axes)
    b = np.cross(d, a)
    grid(m, c, [p + r * (a * cos(t) + b * sin(t)) for t in np.linspace(0, 2 * pi, n + 1)], wrap=True)


def ell(m, c, o, size, n=12):
    grid(m, c, [[V(o) + V(size) * V([cos(t) * cos(u), sin(u), sin(t) * cos(u)]) for u in np.linspace(-1.57, 1.57, n // 2 + 1)] for t in np.linspace(0, 2 * pi, n + 1)], wrap=True)


def lathe(m, c, x, y, s, profile, n=36):
    grid(m, c, [[[x + cos(t) * r, y + sin(t) * r, z * s] for r, z in profile] for t in np.linspace(0, 2 * pi, n + 1)], wrap=True)


def F(x):
    """Semiancho de la sección de la carrocería a la altura del guardabarros."""
    return np.interp(x, [-2.25, -2, -1.4, -0.8, 0.3, 1.4, 1.9, 2.25], [0.895, 0.95, 0.957, 0.94, 0.937, 0.954, 0.917, 0.831])


def belt(x):
    return np.interp(x, [-2.25, -1.6, -1, 0, 0.7, 1.5, 2.25], [0.994, 1.013, 0.969, 0.929, 0.925, 0.931, 0.772])


def edge(x, z):
    return x - np.sign(x) * max(0, (abs(x) - 1.5) / 0.75) ** 2 * (0.043 * (z / 0.94) ** 2 + 0.17 * (z / 0.94) ** 6)


def panel(x, y, s, add=0):
    d = belt(x) - y
    z = F(x) + np.interp(d, [0, 0.045, 0.09, 0.155, 0.19, 0.29, 0.5, 0.63, 0.81], [-0.093, -0.028, -0.005, 0.001, -0.011, -0.001, -0.024, -0.058, -0.083]) + add
    return [edge(x, z), y, s * z]


def cab(x, y, s, add=0):
    h = y - belt(x)
    return [x, y, s * (F(x) - 0.094 - 0.32 * h - 0.135 * h * h + add)]


def cabx(x, t, s, add=0):
    h = np.interp(x, [-1.65, -1.46, -1.16, -0.93, -0.67, -0.34, -0.08, 0.18, 0.35, 0.49, 0.68, 0.86, 1.04], [0.011, 0.11, 0.288, 0.39, 0.48, 0.516, 0.528, 0.521, 0.477, 0.398, 0.285, 0.156, 0.006])
    return cab(x, belt(x) + h * t, s, add)


def canopy(x, u, crown, lift=0):
    x, y, z = cabx(x, 1, 1)
    return [x, y + crown * (1 - u * u) + lift, z * u]
# Las variantes usan las mismas referencias de ejes, techo, ruedas y luces.
for far in [False, True]:
    groups = {}
    xs = list(np.linspace(-2.25, 2.25, 10 if far else 59))
    for center in (-1.345, 1.345):
        xs += list(center + 0.391 * np.cos(np.linspace(0, pi, 7 if far else 30)))
        xs.extend([center - 0.393, center + 0.393])
    xs = sorted(set(xs))
    for s in [1, -1]:
        rows = []
        for x in xs:
            d = abs(abs(x) - 1.345)
            bottom = 0.338 + sqrt(max(0, 0.391 ** 2 - d ** 2)) if d <= 0.39101 else 0.196
            b = belt(x)
            ys = [b] + [b - k for k in ([0.12, 0.31] if far else [0.043, 0.092, 0.152, 0.19, 0.24, 0.36, 0.5, 0.63])] + [bottom]
            rows.append([panel(x, max(y, bottom), s) for y in ys] + [[edge(x, 0.63), bottom - 0.008, s * 0.63]])
        grid(P, white, rows, [0, 0, s])
        for center in (-1.345, 1.345):
            arc = [panel(center + 0.391 * cos(t), 0.338 + 0.391 * sin(t), s, 0.002) for t in np.linspace(0, pi, 7 if far else 34)]
            if not far:
                tube(P, white, arc, 0.012)
                tube(T, black, [[x, y - 0.013, z - s * 0.009] for x, y, z in arc], 0.01)
            grid(T, black, [[[x, y - 0.009, z], [x, y - 0.009, s * 0.52]] for x, y, z in arc], [0, -1, 0])
        if not far:
            # Moldura inferior y línea de cintura.
            for start, end in [(-2.22, -1.76), (-0.94, 0.94), (1.76, 2.22)]:
                grid(T, 0x242629, [[panel(x, 0.198, s, 0.009), panel(x, 0.239, s, 0.009)] for x in np.linspace(start, end, 11)], [0, 0, s])
            grid(P, 0xc2c4c8, [[panel(x, belt(x) - k, s, 0.005) for k in [0.139, 0.15, 0.18]] for x in np.linspace(-2.12, 1.913, 35)], [0, 0, s])
        # Cristales laterales y parantes.
        xc = [-1.65, -1.46, -1.16, -0.93, -0.67, -0.34, -0.08, 0.18, 0.35, 0.49, 0.68, 0.86, 1.04]
        grid(G, smoke, [[cabx(x, t, s) for t in [0, 0.5, 1]] for x in xc], [0, 0, s])
        for a, b, m, c in [(-1.65, -1.16, P, white), (-0.23, -0.14, T, black), (-0.97, -0.93, T, black)]:
            grid(m, c, [[cabx(x, t, s, 0.009) for t in [0, 0.5, 1]] for x in [a, (a + b) / 2, b]], [0, 0, s])
        tube(P, white, [cabx(x, 1, s, 0.002) for x in xc], 0.042, 5 if far else 9)
        if not far:
            tube(T, black, [cabx(x, 0.961, s, 0.003) for x in xc], 0.036)
            tube(A, chrome, [cabx(x, 0, s, 0.006) for x in xc], 0.014)
            tube(T, black, [cabx(x, 0.035, s, 0.004) for x in xc], 0.012)
            for x in [-0.995, -0.2, 0.863]:
                path = [panel(x + delta, y, s, 0.005) for y, delta in [(belt(x), 0), (belt(x) - 0.05, 0.014), (belt(x) - 0.1, 0.02), (belt(x) - 0.16, 0.02), (belt(x) - 0.19, 0.022), (0.62, 0.02), (0.43, 0.015), (0.305, -0.016), (0.277, -0.055)]]
                tube(T, black, path, 0.006)
            tube(T, black, [panel(x, 0.277, s, 0.004) for x in np.linspace(-0.91, 0.81, 12)], 0.006)
            tube(T, black, [panel(x, 0.217, s, 0.004) for x in np.linspace(-0.92, 0.91, 12)], 0.027)
            for x in [-0.8, -0.045]:
                y = belt(x) - 0.12
                ell(T, black, [x, y, s * (F(x) - 0.005)], [0.111, 0.03, 0.009])
                ell(P, white, [x, y + 0.004, s * (F(x) + 0.005)], [0.103, 0.022, 0.018])
            tube(T, black, [cab(0.738, 0.985, s), [0.693, 1.023, s * 0.978]], 0.037)
            ell(T, black, [0.688, 1.044, s * 0.994], [0.104, 0.067, 0.12])
            ell(P, white, [0.692, 1.071, s * 0.997], [0.101, 0.049, 0.123])
            ell(A, chrome, [0.608, 1.054, s * 0.998], [0.019, 0.042, 0.094])
            tube(L, 0xe6dbc1, [[0.746, 1.044, s * 1.085], [0.685, 1.044, s * 1.115]], 0.008)
        # Neumático, llanta, disco de freno y rayos.
        for wx in [-1.345, 1.345]:
            N = 10 if far else 44
            profile = [(0.31, 0.709), (0.34, 0.89), (0.214, 0.939)] if far else [(0.19, 0.706), (0.285, 0.706), (0.32, 0.724), (0.339, 0.752), (0.34, 0.766), (0.332, 0.772), (0.34, 0.779), (0.34, 0.811), (0.331, 0.817), (0.34, 0.824), (0.34, 0.856), (0.331, 0.863), (0.34, 0.869), (0.339, 0.889), (0.33, 0.912), (0.311, 0.931), (0.278, 0.943), (0.24, 0.945), (0.218, 0.939), (0.209, 0.928)]
            lathe(RUBBER, tyre, wx, 0.34, s, profile, N)
            lathe(A, 0x555b60, wx, 0.34, s, [(0.001, 0.94), (0.218, 0.94)] if far else [(0.001, 0.91), (0.204, 0.91), (0.21, 0.928), (0.22, 0.946), (0.228, 0.936), (0.229, 0.8)], N)
            if far:
                continue
            lathe(A, chrome, wx, 0.34, s, [(0.215, 0.945), (0.22, 0.948), (0.225, 0.944)], N)
            lathe(A, 0x9c9a94, wx, 0.34, s, [(0.07, 0.917), (0.172, 0.917)], N)
            lathe(A, 0x272931, wx, 0.34, s, [(0.001, 0.957), (0.041, 0.957), (0.058, 0.941), (0.073, 0.925)], 24)
            ell(L, 0x9d2516, [wx - 0.135, 0.34, 0.923 * s], [0.041, 0.084, 0.013])
            for t in np.arange(0, 2 * pi, pi / 5):

                def wheel(r, a, z):
                    return [wx + r * cos(t + a), 0.34 + r * sin(t + a), s * z]
                for side in [-1, 1]:
                    grid(A, chrome, [[wheel(r, a + f * w, z) for f in [-1, 1]] for r, a, w, z in [(0.045, 0, 0.18, 0.947), (0.119, 0.078 * side, 0.071, 0.956), (0.214, 0.179 * side, 0.041, 0.942)]], [0, 0, s])
                if int(round(t * 5 / pi)) % 2 == 0:
                    ell(A, chrome, wheel(0.034, 0, 0.96), [0.007, 0.007, 0.006], 6)
            for rr in [0.259, 0.301]:
                lathe(RUBBER, 0x333437, wx, 0.34, s, [(rr - 0.002, 0.944), (rr, 0.947), (rr + 0.002, 0.944)], N)
    # Techo, luneta y parabrisas.
    for arr, m, c in [(xc[:6], G, smoke), (xc[5:9], P, white), (xc[8:], G, smoke)]:
        grid(m, c, [[canopy(x, u, 0.044 if m == P else 0.038)
                     for u in np.linspace(-1, 1, 5 if far else 13)] for x in arr], [0, 1, 0])
    for arr in [[x for x in xs if x < -1.65] + [-1.65], [1.04] + [x for x in xs if x > 1.04]]:
        grid(P, white, [[[edge(x, u * (F(x) - 0.093)), belt(x) + 0.042 * (1 - u * u) + 0.019 * sin(3.8 * u) ** 4 * (1 - u ** 2), u * (F(x) - 0.093)] for u in np.linspace(-1, 1, 7 if far else 21)] for x in arr], [0, 1, 0])
    if not far:
        for offset in [-0.48, 0.49]:
            pivot = canopy(0.973, offset, 0.038, 0.023)
            tip = canopy(0.84, offset + 0.19, 0.038, 0.052)
            tube(T, black, [pivot, canopy(0.909, offset + 0.12, 0.038, 0.035), tip], 0.008)
            blade = [canopy(0.825 + 0.072 * (u - offset), u, 0.038, 0.039)
                     for u in np.linspace(offset - 0.27, offset + 0.23, 8)]
            tube(T, 0x272b2b, blade, 0.011)
        for s in [1, -1]:
            tube(T, black, [[edge(x, 0.65), belt(x) + 0.042 * (1 - u * u) + 0.019 * sin(3.8 * u) ** 4 * (1 - u ** 2), s * 0.65] for x in np.linspace(1.04, 2.24, 15) for u in [0.65 / (F(x) - 0.093)]], 0.005)
        # Butacas, tablero y volante.
        for sx in [-0.773, 0.075]:
            for sz in [-0.404, 0.404]:
                ell(T, 0x242529, [sx, 0.816, sz], [0.126, 0.338, 0.281])
                ell(T, 0x252728, [sx - 0.063, 1.205 if sx > 0 else 1.144, sz], [0.079, 0.104, 0.157])
                ell(T, 0x29292d, [sx + 0.205, 0.587, sz], [0.292, 0.11, 0.275])
        ell(T, black, [0.81, 0.854, 0], [0.276, 0.135, 0.82], 20)
        tube(T, black, [[0.48 + 0.06 * sin(t), 0.931 + 0.158 * sin(t), -0.4 + 0.16 * cos(t)] for t in np.linspace(0, 2 * pi, 27)], 0.017)
        ell(T, black, [0.49, 0.936, -0.4], [0.046, 0.063, 0.067])
        for s in [1, -1]:
            grid(T, black, [[[x, y, s * 0.797] for y in [0.268, 0.905]] for x in [-1.23, 0.989]], [0, 0, -s])
    grid(T, black, [[[x, 0.198, z] for z in [-0.762, 0.762]] for x in [-2.158, 2.16]], [0, -1, 0])
    for s in [1, -1]:
        x = s * 2.25

        def nose(z, y, add=0):
            return [edge(x, z) + s * (add + np.interp(y, [0.196, 0.29, 0.417, 0.521, 0.65, 0.826, 1.04], [-0.059, -0.011, -0.004, -0.029, -0.003, -0.013, -0.035])), y, z]
        # Transición entre paragolpes y guardabarros.

        def fascia(z):
            return [nose(z, y) for y in [0.196, 0.29, 0.417, 0.521, 0.65, belt(x) - 0.051]] + [[edge(x, z), belt(x) + 0.042 * (1 - (z / (F(x) - 0.093)) ** 2), z]]
        grid(P, white, [fascia(z) for z in np.linspace(-F(x) + 0.093, F(x) - 0.093, 9 if far else 39)], [s, 0, 0])
        for side in [-1, 1]:
            line = fascia(side * (F(x) - 0.093))
            outer = [panel(x, p[1], side) for p in line]
            mid = [[(u[0] + v[0]) * 0.5 + s * 0.013, u[1], (u[2] + v[2]) * 0.5 + side * 0.017] for u, v in zip(line, outer)]
            grid(P, white, [line, mid, outer], [s, 0, side])
        for sign in [-1, 1]:
            coords = [(0.377, 0.601, 0.678), (0.475, 0.576, 0.699), (0.69, 0.605, 0.729), (0.808, 0.669, 0.745)] if s > 0 else [(0.215, 0.709, 0.808), (0.44, 0.684, 0.83), (0.75, 0.72, 0.865), (0.88, 0.794, 0.862)]
            grid(L, 0x24272f if s > 0 else 0x66161e, [[nose(sign * z, y, 0.019) for y in [b, t]] for z, b, t in coords], [s, 0, 0])
            tube(L, 0xedf5ff if s > 0 else red, [nose(sign * z, t - 0.017, 0.033) for z, b, t in coords], 0.014 if s > 0 else 0.02)
            if not far:
                tube(L, 0x727c84 if s > 0 else 0xda1912, [nose(sign * z, b + 0.02, 0.032) for z, b, t in coords], 0.009)
                for d in [0.496, 0.607]:
                    ell(A, chrome if s > 0 else red, nose(sign * d, 0.646 if s > 0 else 0.76, 0.037), [0.022, 0.029, 0.043])
                grid(T, black, [[nose(sign * z, b + (t - b) * u, 0.04) for u in [0, 0.25, 0.5, 0.75, 1]] for z, b, t in [(0.535, 0.264, 0.354), (0.647, 0.253, 0.445), (0.692, 0.249, 0.49), (0.752, 0.261, 0.479), (0.784, 0.262, 0.468)]], [s, 0, 0])
                if s < 0:
                    tube(L, red, [nose(sign * z, 0.34, 0.057) for z in [0.596, 0.63, 0.673, 0.719, 0.756]], 0.019, 6)
                for h in [0.3, 0.345, 0.39] if s > 0 else []:
                    tube(A, 0x44474d, [nose(sign * z, h, 0.048) for z in [0.644, 0.68, 0.719, 0.756]], 0.009, 4)
        if s > 0:
            grid(T, black, [[nose(z, y, 0.021) for y in [0.243, 0.31, 0.42, 0.52, 0.582]] for z in np.linspace(-0.46, 0.46, 11)], [s, 0, 0])
            if not far:
                for y in np.linspace(0.275, 0.558, 8):
                    tube(A, 0x464750, [nose(z, y, 0.029) for z in np.linspace(-0.46, 0.46, 7)], 0.008, 4)
                tube(A, chrome, [nose(z, 0.579, 0.029) for z in np.linspace(-0.46, 0.46, 7)], 0.009)
        else:
            tube(T, black, [nose(z, 0.842, 0.027) for z in np.linspace(-0.815, 0.815, 13)], 0.013)
            tube(L, red, [nose(z, 0.794, 0.024) for z in np.linspace(-0.651, 0.651, 13)], 0.009)
        tube(T, black, [nose(z, 0.218, 0.028) for z in np.linspace(-0.79, 0.79, 13)], 0.028)
        if not far:
            y = 0.454 if s > 0 else 0.556
            for size, c, off in [(1.08, black, 0.045), (1, 0xeaece1, 0.052)]:
                grid(T, c, [[nose(z, h, off) for h in [y - 0.061 * size, y + 0.061 * size]] for z in [-0.244 * size, 0, 0.244 * size]], [s, 0, 0])
            glyphs = ['adefg', 'adef', 'abcdef', 'abcdfg', 'bc', 'abdeg']
            segments = {'a': (0, 1, 1, 1), 'b': (1, 1, 1, 0), 'c': (1, 0, 1, -1), 'd': (1, -1, 0, -1), 'e': (0, -1, 0, 0), 'f': (0, 0, 0, 1), 'g': (0, 0, 1, 0)}
            for j, glyph in enumerate(glyphs):
                for k in glyph:
                    q, r, w, h = segments[k]
                    z = -0.176 + 0.055 * j + (0.04 if j > 2 else 0)
                    tube(T, black, [nose(-s * (z + q * 0.03), y + r * 0.03, 0.061), nose(-s * (z + w * 0.03), y + h * 0.03, 0.061)], 0.005, 4)
    # Una malla indexada por material y nivel de detalle.
    for m, (p, n, col, faces, num) in groups.items():
        assert num < 65536, 'Los índices de este GLB son de 16 bits'
        key = ('Far' if far else 'Near') + '_' + doc['materials'][m]['name']
        attrs = {k: acc(np.concatenate(ar)) for k, ar in [('POSITION', p), ('NORMAL', n), ('COLOR_0', col)]}
        prim = dict(attributes=attrs, indices=acc(np.concatenate(faces), True), material=m)
        doc['scenes'][0]['nodes'].append(len(doc['nodes']))
        doc['nodes'].append(dict(mesh=len(doc['meshes']), name=key))
        doc['meshes'].append(dict(name=key, primitives=[prim]))
        print(key, num, len(np.concatenate(faces)) // 3)

# Empaquetado de los bloques JSON y BIN.
doc['buffers'] = [dict(byteLength=len(buf))]
j = json.dumps(doc, separators=(',', ':')).encode()
while len(j) % 4:
    j += b' '
Path(__file__).with_name('litoral.glb').write_bytes(struct.pack('<4sIIII', b'glTF', 2, 28 + len(j) + len(buf), len(j), 0x4e4f534a) + j + struct.pack('<II', len(buf), 0x004e4942) + buf)
