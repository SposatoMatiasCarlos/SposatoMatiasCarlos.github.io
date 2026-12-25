"""Prepara i fiori della Home (public/flowers/<nome>.bin), in due passi.

Uso:   python scripts/flowers/build_flowers.py [rose] [hibiscus]
Serve: Python 3 con numpy (python -m pip install numpy) e Node con le dipendenze del sito

Ogni fiore viene da un modello 3D con licenza libera, scaricato da Objaverse (la copia
pubblica dei modelli Sketchfab con licenza Creative Commons) e tenuto in scripts/flowers/.cache:
- rose: "Rose" di Heliona (CC BY 4.0), un fiore aperto e fermo. Il bocciolo lo costruiamo noi:
  ogni petalo, steso, viene avvolto attorno all'asse, a strati (vedi wrap_bud).
- hibiscus: "Blooming hibiscus time-lapse animation" di Zacxophone (CC BY 4.0), con lo
  scheletro e l'animazione della fioritura fatti dall'autore. Teniamo solo il fiore (niente
  vaso, terra e foglie).

1. Questo script fa la geometria: legge il modello, lo porta nelle coordinate del sito, trova i
   petali e la loro forma chiusa, e scrive .cache/<nome>.geo.
2. bake.mjs (lo lancia lui) alleggerisce la mesh, calcola la luce (ombre morbide, rimbalzi tra
   i petali, luce che li attraversa) e scrive il file finale, che descrive.

Le coordinate sono quelle del fiore aperto: centro nell'origine, raggio dei petali 1, Y in alto;
l'ibisco aperto guarda verso +Z.
"""
import json
import os
import struct
import subprocess
import sys
import urllib.request

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
CACHE = os.path.join(HERE, '.cache')
OBJAVERSE = 'https://huggingface.co/datasets/allenai/objaverse/resolve/main/'

FLOWERS = {
    'hibiscus': {
        'file': 'glbs/000-065/da147442fce045518f9e0eb6b97b3c06.glb',
        'credit': {
            'title': 'Blooming hibiscus time-lapse animation',
            'author': 'Zacxophone',
            'url': 'https://sketchfab.com/3d-models/da147442fce045518f9e0eb6b97b3c06',
            'license': 'CC BY 4.0',
        },
    },
    'rose': {
        'file': 'glbs/000-111/6281bf3703584323bb4d8326f1f1b59d.glb',
        'credit': {
            'title': 'Rose',
            'author': 'Heliona',
            'url': 'https://sketchfab.com/3d-models/6281bf3703584323bb4d8326f1f1b59d',
            'license': 'CC BY 4.0',
        },
    },
}

# ---------------------------------------------------------------------------------------------
# glTF/GLB minimo

COMP = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
NCOMP = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


class Gltf:
    def __init__(self, path):
        data = open(path, 'rb').read()
        magic, _, length = struct.unpack_from('<4sII', data, 0)
        assert magic == b'glTF', 'non è un GLB'
        off = 12
        self.bin = b''
        while off < length:
            clen, ctype = struct.unpack_from('<I4s', data, off)
            chunk = data[off + 8: off + 8 + clen]
            if ctype == b'JSON':
                self.j = json.loads(chunk.decode('utf-8'))
            elif ctype == b'BIN\x00':
                self.bin = chunk
            off += 8 + clen

    def accessor(self, i):
        a = self.j['accessors'][i]
        n = NCOMP[a['type']]
        dt = COMP[a['componentType']]
        count = a['count']
        bv = self.j['bufferViews'][a['bufferView']]
        off = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
        size = np.dtype(dt).itemsize
        stride = bv.get('byteStride', 0) or n * size
        if stride == n * size:
            arr = np.frombuffer(self.bin, dtype=dt, count=count * n, offset=off).reshape(count, n)
        else:
            raw = np.frombuffer(self.bin, dtype=np.uint8, count=stride * (count - 1) + n * size, offset=off)
            arr = np.lib.stride_tricks.as_strided(raw, (count, n * size), (stride, 1)).copy().view(dt).reshape(count, n)
        if a.get('normalized'):
            arr = arr.astype(np.float64) / np.iinfo(dt).max
        return arr

    def node_local(self, i, override=None):
        if override is not None and i in override:
            return override[i]
        n = self.j['nodes'][i]
        if 'matrix' in n:
            return np.array(n['matrix'], dtype=np.float64).reshape(4, 4).T
        return trs(n.get('translation', [0, 0, 0]), n.get('rotation', [0, 0, 0, 1]), n.get('scale', [1, 1, 1]))

    def world(self, override=None):
        out = {}
        scene = self.j['scenes'][self.j.get('scene', 0)]

        def walk(i, parent):
            m = parent @ self.node_local(i, override)
            out[i] = m
            for c in self.j['nodes'][i].get('children', []):
                walk(c, m)
        for r in scene['nodes']:
            walk(r, np.eye(4))
        return out

    def primitive(self, mesh):
        p = self.j['meshes'][mesh]['primitives'][0]
        at = p['attributes']
        get = lambda k: self.accessor(at[k]).astype(np.float64) if k in at else None
        idx = self.accessor(p['indices']).reshape(-1, 3).astype(np.int64)
        joints = self.accessor(at['JOINTS_0']).astype(np.int64) if 'JOINTS_0' in at else None
        return get('POSITION'), get('NORMAL'), idx, joints, get('WEIGHTS_0')


def trs(t, q, s):
    x, y, z, w = q
    r = np.array([
        [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
        [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
        [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
    ])
    m = np.eye(4)
    m[:3, :3] = r * np.asarray(s, dtype=np.float64)
    m[:3, 3] = t
    return m


def slerp(a, b, t):
    d = np.dot(a, b)
    if d < 0:
        b, d = -b, -d
    if d > 0.9995:
        r = a + t * (b - a)
        return r / np.linalg.norm(r)
    th = np.arccos(d)
    return (np.sin((1 - t) * th) * a + np.sin(t * th) * b) / np.sin(th)


def animation_pose(g, t):
    """Matrici locali dei nodi animati al tempo t (prima animazione, interpolazione lineare)"""
    anim = g.j['animations'][0]
    state = {}
    for ch in anim['channels']:
        ni, path = ch['target'].get('node'), ch['target']['path']
        if ni is None or path == 'weights':
            continue
        s = anim['samplers'][ch['sampler']]
        times = g.accessor(s['input']).reshape(-1).astype(np.float64)
        values = g.accessor(s['output']).astype(np.float64)
        if s.get('interpolation') == 'CUBICSPLINE':
            values = values.reshape(len(times), 3, -1)[:, 1]
        k = int(np.clip(np.searchsorted(times, t) - 1, 0, len(times) - 2))
        a = float(np.clip((t - times[k]) / (times[k + 1] - times[k]), 0, 1))
        v = slerp(values[k], values[k + 1], a) if path == 'rotation' else values[k] * (1 - a) + values[k + 1] * a
        n = g.j['nodes'][ni]
        st = state.setdefault(ni, {
            'translation': n.get('translation', [0, 0, 0]),
            'rotation': np.array(n.get('rotation', [0, 0, 0, 1]), dtype=np.float64),
            'scale': n.get('scale', [1, 1, 1]),
        })
        st[path] = v
    return {ni: trs(s['translation'], s['rotation'], s['scale']) for ni, s in state.items()}


def download(entry):
    os.makedirs(CACHE, exist_ok=True)
    path = os.path.join(CACHE, os.path.basename(entry['file']))
    if not os.path.exists(path):
        print('scarico', entry['file'])
        urllib.request.urlretrieve(OBJAVERSE + entry['file'], path)
    return path


# ---------------------------------------------------------------------------------------------
# Attrezzi per le mesh

def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def tri_area(P, T):
    return 0.5 * np.linalg.norm(np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]), axis=1)


def vertex_normals(P, T):
    face = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    n = np.zeros_like(P)
    for k in range(3):
        np.add.at(n, T[:, k], face)
    return normalize(n)


def components(n, T):
    """Per ogni vertice, il numero del pezzo connesso a cui appartiene"""
    label = np.arange(n)
    while True:
        new = label.copy()
        low = label[T].min(1)
        for k in range(3):
            np.minimum.at(new, T[:, k], low)
        new = new[new]
        if (new == label).all():
            return label
        label = new


def nearest(points, among):
    """Per ogni punto, l'indice del più vicino tra gli altri, e la distanza"""
    d2 = (points ** 2).sum(1)[:, None] + (among ** 2).sum(1)[None] - 2 * points @ among.T
    k = d2.argmin(1)
    return k, np.sqrt(np.maximum(d2[np.arange(len(points)), k], 0))


def normalize(v):
    return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)


def top_two(J, W):
    """Per ogni punto, le due ossa col peso maggiore (sommando i pesi della stessa osso) → j0, j1, w0"""
    merged = np.zeros_like(W)
    for i in range(J.shape[1]):
        merged[:, i] = (W * (J == J[:, i:i + 1])).sum(1)
    i0 = merged.argmax(1)
    rows = np.arange(len(J))
    j0 = J[rows, i0]
    w0 = merged[rows, i0]
    m2 = np.where(J == j0[:, None], -1, merged)
    i1 = m2.argmax(1)
    j1 = np.where(m2[rows, i1] > 0, J[rows, i1], j0)
    w1 = np.maximum(m2[rows, i1], 0)
    return j0, j1, w0 / np.maximum(w0 + w1, 1e-9)


def yaw_to(axis):
    """Rotazione attorno a Y che porta la parte orizzontale di axis su +Z"""
    a = np.arctan2(axis[0], axis[2])
    c, s = np.cos(-a), np.sin(-a)
    m = np.eye(4)
    m[0, 0], m[0, 2], m[2, 0], m[2, 2] = c, s, -s, c
    return m


def canonical(center, scale, rot=np.eye(4)):
    t = np.eye(4)
    t[:3, 3] = -center
    s = np.eye(4)
    s[:3, :3] *= scale
    return s @ rot @ t


# ---------------------------------------------------------------------------------------------
# Ibisco: scheletro e animazione dell'autore. Ogni vertice segue le sue due ossa più importanti

HIBISCUS_PARTS = ['petal', 'petal-inner', 'filament', 'stigma', 'column', 'anther', 'calyx', 'stalk']  # nell'ordine delle mesh


def build_hibiscus(entry):
    g = Gltf(download(entry))
    anim = g.j['animations'][0]
    duration = max(float(g.accessor(s['input']).max()) for s in anim['samplers'])
    skin = g.j['skins'][0]
    joints = skin['joints']
    ibm = g.accessor(skin['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1)

    def skin_mats(t):
        w = g.world(animation_pose(g, t))
        return np.stack([w[j] @ ibm[k] for k, j in enumerate(joints)])

    prims = [g.primitive(m) for m in range(len(HIBISCUS_PARTS))]
    first = np.cumsum([0] + [len(p[0]) for p in prims])
    rest = np.concatenate([p[0] for p in prims])
    rest_n = normalize(np.concatenate([p[1] for p in prims]))
    T = np.concatenate([p[2] + o for p, o in zip(prims, first)])
    part = np.concatenate([np.full(len(p[0]), i) for i, p in enumerate(prims)])
    J = np.concatenate([p[3] for p in prims])
    W = np.concatenate([p[4] / p[4].sum(1, keepdims=True) for p in prims])
    j0, j1, w0 = top_two(J, W)
    used = np.unique(np.r_[j0, j1])
    remap = np.zeros(len(joints), np.int64)
    remap[used] = np.arange(len(used))
    j0, j1 = remap[j0], remap[j1]

    def posed(mats):
        M = w0[:, None, None] * mats[j0] + (1 - w0)[:, None, None] * mats[j1]
        return np.einsum('vij,vj->vi', M, np.c_[rest, np.ones(len(rest))])[:, :3], normalize(np.einsum('vij,vj->vi', M[:, :3, :3], rest_n))

    # Fiore aperto: asse dal calice agli stigmi, centro nei petali, raggio dei petali 1
    end = posed(skin_mats(duration)[used])[0]
    axis = normalize(end[part == 3].mean(0) - end[part == 6].mean(0))
    petals = end[part <= 1]
    center = petals.mean(0)
    rot = yaw_to(axis)
    ax = rot[:3, :3] @ axis
    rel = (rot[:3, :3] @ (petals - center).T).T
    radial = np.linalg.norm(rel - np.outer(rel @ ax, ax), axis=1)
    C = canonical(center, 1 / np.percentile(radial, 95), rot)

    frames = 68
    mats = np.stack([C @ skin_mats(duration * k / (frames - 1))[used] for k in range(frames)])
    open_p, open_n = posed(mats[-1])
    closed_p, closed_n = posed(mats[0])
    n = len(rest)
    # I petali, stesi attorno all'asse: l'angolo dal loro mezzo (le venature vanno dritte dal centro al
    # bordo, vedi PETALS_FRAG in shaders.js), la distanza dal centro e dal bordo
    across = np.clip(np.linalg.norm(open_p[:, :2], axis=1), 0, 1)
    pale = (part >= 2) & (part <= 5)  # stami e pistillo sono chiari, calice e gambo no
    param = np.c_[np.zeros(n), across, ~pale, np.where(part <= 1, across, 1)]
    around = np.arctan2(open_p[:, 1], open_p[:, 0])
    _, weld = np.unique(np.round(rest * 1e5).astype(np.int64), axis=0, return_inverse=True)
    weld = weld.reshape(-1)
    piece = components(weld.max() + 1, weld[T])[weld]
    for i in np.unique(piece[part <= 1]):
        v = np.flatnonzero(piece == i)
        middle = np.angle((across[v] * np.exp(1j * around[v])).sum())
        angle = np.angle(np.exp(1j * (around[v] - middle)))
        angle /= np.percentile(np.abs(angle[across[v] > 0.4]), 99)
        param[v, 0] = np.clip(angle, -1, 1) * (0.35 + 0.65 * across[v])
        rim = np.array([across[v][np.abs(angle - x) < 0.06].max(initial=0.5) for x in np.linspace(-1, 1, 41)])
        param[v, 2] = np.clip((np.interp(angle, np.linspace(-1, 1, 41), rim) - across[v]) / 0.2, 0, 1)
    return dict(
        header={'rig': 'bones', 'parts': HIBISCUS_PARTS, 'frames': frames, 'bones': len(used), 'heart': [0, 0.05, 0.4]},
        arrays=dict(index=T, open=open_p, openN=open_n, closed=closed_p, closedN=closed_n, rest=rest, restN=rest_n,
                    bone=np.c_[j0, j1, np.round(w0 * 255)].astype(np.uint8), part=part.astype(np.uint8),
                    param=param,
                    mats=mats[:, :, :3, :]))


# ---------------------------------------------------------------------------------------------
# Rosa: il fiore è aperto e fermo; il bocciolo e la cerniera di ogni petalo li troviamo noi

ROSE_PARTS = ['petal', 'stem', 'leaf', 'thorn']
AXIS = np.array([0.031, 0.009])  # asse del fiore (x, z), misurato sui petali del cuore
CORE = 5  # i petali del cuore, già arrotolati nel modello: nel bocciolo si stringono soltanto


def read_petals(P, N, T, uv):
    """Stende i petali. Nel modello ognuno è un guscio sottile di tre pezzi (faccia esterna, faccia
    interna, bordo) e le UV sono le facce stese quasi senza deformarle: da lì, per ogni vertice,
    il petalo (0 il più interno), a e b (lunghezze di traverso, da un lato all'altro, e dalla base
    alla punta), la distanza dal bordo e se è del pezzo del bordo"""
    _, weld = np.unique(np.round(P * 20000).astype(np.int64), axis=0, return_inverse=True)
    weld = weld.reshape(-1)
    whole = components(weld.max() + 1, weld[T])[weld]
    piece = components(len(P), T)
    out = np.c_[P[:, 0] - AXIS[0], P[:, 2] - AXIS[1]]
    r = np.linalg.norm(out, axis=1)
    ids = np.unique(whole)
    ids = ids[np.argsort([np.percentile(r[whole == i], 97) for i in ids])]
    n = len(P)
    petal, a, b, edge, border = np.zeros(n, np.int64), np.zeros(n), np.zeros(n), np.zeros(n), np.zeros(n)
    info = []
    for k, i in enumerate(ids):
        v = np.where(whole == i)[0]
        names, sizes = np.unique(piece[v], return_counts=True)
        names = names[np.argsort(-sizes)]
        facing = [(N[piece == f][:, [0, 2]] * out[piece == f]).sum(1).mean() for f in names[:2]]
        face = np.where(piece == names[int(np.argmax(facing))])[0]  # la faccia esterna
        tris = T[np.isin(T[:, 0], face)]
        flat = np.c_[uv, np.zeros(n)]
        scale = np.sqrt(tri_area(P, tris).sum() / tri_area(flat, tris).sum())
        base = uv[face[np.argsort(P[face, 1] + 0.6 * r[face])[:12]]].mean(0)
        along = normalize(uv[face].mean(0) - base)
        q = (uv[face] - base) * scale
        # Faccia interna e bordo prendono a e b dal vertice della faccia esterna che hanno accanto
        near, _ = nearest(P[v], P[face])
        a[v] = (q @ np.array([-along[1], along[0]]))[near]
        b[v] = np.maximum(q @ along, 0)[near]
        petal[v] = k
        rim = v[np.isin(piece[v], names[2:])]
        border[rim] = 1
        edge[v] = nearest(np.c_[a[v], b[v]], np.c_[a[rim], b[rim]])[1]
        length, width = b[v].max(), np.abs(a[v]).max()
        middle = P[v[(np.abs(a[v]) < 0.06) & (b[v] > 0.35 * length)]].mean(0)
        azimuth = np.arctan2(middle[2] - AXIS[1], middle[0] - AXIS[0])
        # a cresce nel verso degli angoli attorno all'asse
        turn = np.angle(np.exp(1j * (np.arctan2(out[v, 1], out[v, 0]) - azimuth)))
        a[v] *= np.sign((a[v] * turn)[b[v] > 0.4 * length].sum())
        info.append(dict(length=length, width=width, azimuth=azimuth))
    return petal, a, b, edge, border, info


def read_leaves(P, T, uv):
    """Stende le foglie, che nel modello hanno due facce, ognuna col suo pezzo di UV: per ogni vertice
    a (di traverso, 0 sulla nervatura di mezzo e 1 dove la foglia è più larga), b (dal picciolo alla
    punta), la distanza dal bordo e se è del bordo"""
    n = len(P)
    a, b, edge, border = np.zeros(n), np.zeros(n), np.zeros(n), np.zeros(n)
    piece = components(n, T)
    flat = np.c_[uv, np.zeros(n)]
    for i in np.unique(piece):
        v, tris = np.flatnonzero(piece == i), T[piece[T[:, 0]] == i]
        rim = np.unique(outline(tris))
        border[rim] = 1
        scale = np.sqrt(tri_area(P, tris).sum() / tri_area(flat, tris).sum())
        # L'asse è quello più lungo, verso la punta (nelle UV sta sempre in basso)
        axes = np.linalg.eigh(np.cov(uv[v].T))[1]
        along = axes[:, 1] * np.sign(axes[1, 1])
        q = uv * scale @ np.c_[[-along[1], along[0]], along]
        low, high = q[v, 1].min(), q[v, 1].max()
        b[v] = (q[v, 1] - low) / (high - low)
        # La nervatura sta a metà tra i due lati, e la foglia può essere un po' curva
        steps = np.linspace(0.1, 0.95, 18)
        sides = []
        for side in (-1, 1):
            r = rim[side * (q[rim, 0] - q[v, 0].mean()) > 0]
            r = r[np.argsort(b[r])]
            sides.append(np.interp(steps, b[r], q[r, 0]))
        middle = np.polyval(np.polyfit(steps, (sides[0] + sides[1]) / 2, 3), b[v])
        a[v] = np.clip((q[v, 0] - middle) / np.abs(sides[1] - sides[0]).max() * 2, -1, 1)
        edge[v] = nearest(q[v], q[rim])[1]
    return a, b, edge, border


def outline(T):
    """I lati che stanno in un triangolo solo: il bordo di un pezzo"""
    E, count = np.unique(np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), axis=1), axis=0, return_counts=True)
    return E[count == 1]


def serrated(P, N, T, b, tooth=4, depth=0.3):
    """Il bordo delle foglie di rosa è a dentini rivolti verso la punta: ogni dente è lungo tooth
    vertici, e sporge di depth volte la sua lunghezza"""
    _, weld = np.unique(np.round(P * 20000).astype(np.int64), axis=0, return_inverse=True)
    weld = weld.reshape(-1)
    push, count = np.zeros((weld.max() + 1, 3)), np.zeros(weld.max() + 1)
    piece = components(len(P), T)
    for i in np.unique(piece):
        tris = T[piece[T[:, 0]] == i]
        E = outline(tris)
        near = {}
        for x, y in E:
            near.setdefault(x, []).append(y)
            near.setdefault(y, []).append(x)
        # Dalla punta si scende lungo i due lati
        tip = max(near, key=lambda x: b[x])
        inside = P[tris].mean((0, 1))
        for first in near[tip]:
            path = [tip, first]
            while b[path[-1]] > 0.1 and len(path) < len(near):
                path.append(next(y for y in near[path[-1]] if y != path[-2]))
            path = np.array(path)
            step = np.linalg.norm(np.diff(P[path], axis=0), axis=1)
            tangent = normalize(np.gradient(P[path], axis=0))
            out = normalize(np.cross(tangent, N[path]))
            out *= np.sign(((P[path] - inside) * out).sum(1).mean())
            size = depth * tooth * np.convolve(np.r_[step, step[-1]], np.ones(5) / 5, 'same')
            size *= smoothstep(0.1, 0.25, b[path]) * (1 - (np.arange(len(path)) % tooth) / tooth)
            np.add.at(push, weld[path], out * size[:, None])
            np.add.at(count, weld[path], 1)
    return P + (push / np.maximum(count, 1)[:, None])[weld]


def rounded(P, N, T, extra, longest, among=None):
    """Da vicino le pieghe e i bordi dei petali del modello sono a spigoli. Ogni lato più lungo di
    longest si divide in due, e il punto nuovo sta sulla curva che passa per quelli accanto.
    extra: altri numeri dei vertici, che lì sono a metà. among: solo i lati di questi triangoli"""
    _, first, weld = np.unique(np.round(P * 20000).astype(np.int64), axis=0, return_index=True, return_inverse=True)
    weld, Q = weld.reshape(-1), P[first]
    code = lambda e: np.sort(e, axis=-1) @ np.array([len(P), 1])  # un numero per ogni lato
    used = T if among is None else T[among]
    E = weld[np.concatenate([used[:, [0, 1]], used[:, [1, 2]], used[:, [2, 0]]])]
    E = np.unique(np.sort(E, axis=1), axis=0)
    E = E[E[:, 0] != E[:, 1]]
    src, dst = np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]]
    dst = dst[np.argsort(src, kind='stable')]
    degree = np.bincount(src, minlength=len(Q))
    start = np.cumsum(degree) - degree

    def tangent(i, d, length):
        """La direzione della curva in i, dove comincia un lato che va verso d: tra quella e quella del
        lato che arriva in i, se ce n'è uno quasi in fila (il più corto conta di più)"""
        n = degree[i]
        begin = np.cumsum(n) - n
        row = np.repeat(np.arange(len(i)), n)
        came = Q[i][row] - Q[dst[np.arange(len(row)) - begin[row] + start[i][row]]]
        size = np.linalg.norm(came, axis=1)
        along = (came * d[row]).sum(1) / size
        score = along - 10 * (size < length[row] * 0.08)
        best = np.flatnonzero(score == np.maximum.reduceat(score, begin)[row])
        best = best[np.unique(row[best], return_index=True)[1]]
        curve = normalize(came[best] / size[best][:, None] ** 1.5 + d / length[:, None] ** 0.5)
        return np.where((along[best] < 0.6)[:, None], d, curve)

    length = np.linalg.norm(Q[E[:, 1]] - Q[E[:, 0]], axis=1)
    E, length = E[length > longest], length[length > longest]
    d = (Q[E[:, 1]] - Q[E[:, 0]]) / length[:, None]
    middle = (Q[E[:, 0]] + Q[E[:, 1]]) / 2 + (tangent(E[:, 0], d, length) + tangent(E[:, 1], -d, length)) * length[:, None] / 8
    order = np.argsort(code(E))
    codes, middle = code(E)[order], middle[order]

    # Ogni lato diviso ha un vertice nuovo per ogni pezzo che lo usa (hanno normali loro)
    sides = np.stack([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]], axis=1)
    where = np.minimum(np.searchsorted(codes, code(weld[sides])), len(codes) - 1)
    split = codes[where] == code(weld[sides])
    _, one, number = np.unique(code(sides[split]), return_index=True, return_inverse=True)
    i, j = sides[split][one].T
    new = np.full(split.shape, -1)
    new[split] = len(P) + number.reshape(-1)
    # I triangoli si dividono in due, tre o quattro, girati in modo che il primo lato sia diviso (se
    # sono due, il terzo no)
    count = split.sum(1)
    turn = np.where(count == 1, split.argmax(1), np.where(count == 2, (split.argmin(1) + 1) % 3, 0))
    rows = np.arange(len(T))[:, None]
    a, b, c = T[rows, (turn[:, None] + [0, 1, 2]) % 3].T
    ab, bc, ca = new[rows, (turn[:, None] + [0, 1, 2]) % 3].T
    pick = lambda n, *corners: np.stack([x[count == n] for x in corners], axis=1).reshape(-1, 3)
    triangles = np.concatenate([
        pick(0, a, b, c), pick(1, a, ab, c, ab, b, c), pick(2, ab, b, bc, a, ab, bc, a, bc, c),
        pick(3, a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca),
    ])
    return np.r_[P, middle[where[split][one]]], np.r_[N, normalize(N[i] + N[j])], triangles, np.r_[extra, (extra[i] + extra[j]) / 2]


def wrap_bud(P, petal, a, b, edge, info, lift=None):
    """La forma chiusa: ogni petalo steso si avvolge attorno all'asse, un po' di sbieco (i bordi
    salgono a spirale), lungo un profilo a uovo lungo quanto lui; i petali stanno a strati, il più
    esterno nel fiore è il più esterno nel bocciolo, e non si toccano. lift (0-1): dove un bordo
    è scoperto, e si arriccia appena in fuori"""
    C = np.zeros_like(P)
    r = np.hypot(P[:, 0] - AXIS[0], P[:, 2] - AXIS[1])
    for k, f in enumerate(info):
        v = np.where(petal == k)[0]
        if k < CORE:
            y = P[v, 1]
            s, turn = 1 - 0.52 * smoothstep(-0.35, 0.55, y), 0.5 * smoothstep(-0.3, 0.6, y)
            x, z = (P[v, 0] - AXIS[0]) * s, (P[v, 2] - AXIS[1]) * s
            C[v] = np.c_[AXIS[0] + x * np.cos(turn) - z * np.sin(turn), y * 0.96, AXIS[1] + x * np.sin(turn) + z * np.cos(turn)]
            continue
        layer = k - CORE
        out = layer / (len(info) - CORE - 1)
        belly, neck, end = 0.15 + 0.0118 * layer, 0.035 + 0.0045 * layer, 1.5  # raggio alla pancia e in cima
        foot = v[b[v] < 0.05]
        r0, y0 = min(r[foot].mean(), belly * 0.5), P[foot, 1].mean()
        # Il profilo, per lunghezza: esce dalla base quasi piatto, si raddrizza alla pancia e
        # poi si piega verso l'asse di quel tanto che lo porta al raggio della cima
        t = np.linspace(0, 1, 200)
        a0 = np.radians(50 - 42 * out)
        rise = lambda x: np.minimum(a0 + (np.pi / 2 - a0) * smoothstep(-0.15, 1.1, x), np.pi / 2)
        up = (belly - r0) / np.trapezoid(np.cos(rise(t)), t)
        lo, hi = 0, 1.5
        for _ in range(40):
            lean = (lo + hi) / 2
            if np.trapezoid(np.sin(lean * t ** 1.25), t) * (end - up) < belly - neck:
                lo = lean
            else:
                hi = lean
        s = np.linspace(0, 1.75, 900)
        angle = np.where(s < up, rise(s / up), np.pi / 2 + lean * np.clip((s - up) / (end - up), 0, 1) ** 1.25)
        step = np.diff(s)
        profile_r = r0 + np.r_[0, np.cumsum((np.cos(angle[1:]) + np.cos(angle[:-1])) / 2 * step)]
        profile_r = np.maximum(np.where(s > end, np.interp(end, s, profile_r), profile_r), 0.03 + 0.004 * layer)
        profile_y = y0 + np.r_[0, np.cumsum((np.sin(angle[1:]) + np.sin(angle[:-1])) / 2 * step)]
        slant = 0.2 * (0.75 + 0.25 * out)
        across = a[v] * np.cos(slant) + b[v] * np.sin(slant)
        height = np.maximum(b[v] * np.cos(slant) - a[v] * np.sin(slant), 0)
        rr = np.interp(height, s, profile_r)
        th = f['azimuth'] - slant * 1.1 + across / np.maximum(rr, f['width'] / 2.45)  # mai più di un giro
        if lift is not None:
            rr = rr + 0.055 * lift[v] * np.exp(-(edge[v] / 0.09) ** 2) * smoothstep(0.25, 0.7, b[v] / f['length'])
        wrapped = np.c_[AXIS[0] + rr * np.cos(th), np.interp(height, s, profile_y), AXIS[1] + rr * np.sin(th)]
        w = smoothstep(0, 0.16, b[v])[:, None]  # la base resta attaccata dov'è
        C[v] = P[v] * (1 - w) + wrapped * w
    return C


def uncovered(C, petal, count):
    """Quanto ogni vertice del bocciolo è scoperto (0-1): nessun petalo più esterno gli sta davanti.
    I petali si segnano, dal più esterno, su una griglia di angoli e altezze"""
    rows, cols = 100, 160
    y = np.clip(((C[:, 1] + 0.55) / 1.7 * rows).astype(int), 0, rows - 1)
    th = (np.arctan2(C[:, 2] - AXIS[1], C[:, 0] - AXIS[0]) / (2 * np.pi) * cols).astype(int) % cols
    grid = np.zeros((rows, cols))
    free = np.ones(len(C))
    for k in range(count - 1, CORE - 1, -1):
        v = petal == k
        soft = grid
        for _ in range(9):
            pad = np.pad(soft, ((1, 1), (0, 0)), 'edge')
            soft = (np.roll(soft, 1, 1) + np.roll(soft, -1, 1) + pad[2:] + pad[:-2] + 2 * soft) / 6
        free[v] = 1 - smoothstep(0.02, 0.45, soft[y[v], th[v]])
        grid[y[v], th[v]] = 1
        for _ in range(2):  # chiude i buchi tra un vertice e l'altro
            grid = np.maximum.reduce([grid, np.roll(grid, 1, 1), np.roll(grid, -1, 1), np.r_[grid[1:], grid[-1:]], np.r_[grid[:1], grid[:-1]]])
    return free


def build_rose(entry):
    g = Gltf(download(entry))
    meshes = {}
    for ni, m in g.world().items():
        n = g.j['nodes'][ni]
        kind = next((k for k in ROSE_PARTS if 'mesh' in n and k in n.get('name', '').lower()), None)
        if kind:
            P, N, T, _, _ = g.primitive(n['mesh'])
            uv = g.accessor(g.j['meshes'][n['mesh']]['primitives'][0]['attributes']['TEXCOORD_0']).astype(np.float64)
            meshes[kind] = ((np.c_[P, np.ones(len(P))] @ m.T)[:, :3], normalize(N @ np.linalg.inv(m[:3, :3])), T, uv)
    # Centro nei petali, raggio dei petali 1
    petals = meshes['petal'][0]
    center = petals.mean(0)
    scale = 1 / np.percentile(np.linalg.norm((petals - center)[:, [0, 2]], axis=1), 95)

    P, N, T, uv = meshes['petal']
    P = (P - center) * scale
    petal, a, b, edge, border, info = read_petals(P, N, T, uv)
    before, flat = len(T), np.c_[petal, a, b, edge, border]
    P, N, T, flat = rounded(P, N, T, flat, 0.028)
    for _ in range(2):
        P, N, T, flat = rounded(P, N, T, flat, 0.02, among=flat[T, 4].min(1) == 1)
    petal, (a, b, edge) = np.round(flat[:, 0]).astype(np.int64), flat[:, 1:4].T
    print('rosa: petali arrotondati,', before, '->', len(T), 'triangoli')
    closed = wrap_bud(P, petal, a, b, edge, info)
    closed = wrap_bud(P, petal, a, b, edge, info, uncovered(closed, petal, len(info)))
    sign = np.sign((vertex_normals(P, T) * N).sum(1))[:, None]
    closed_n = vertex_normals(closed, T) * sign

    # Ogni petalo si apre girando sulla sua cerniera, alla base, e intanto si spiega: turn è
    # l'angolo che porta la forma chiusa più vicina a quella aperta, folded la forma chiusa già
    # girata di quell'angolo. Il browser interpola folded e open e poi toglie il giro che manca
    folded, folded_n = closed.copy(), closed_n.copy()
    hinges = []
    for k, f in enumerate(info):
        v = np.where(petal == k)[0]
        hinge = P[v[b[v] < 0.08]].mean(0)
        e = np.array([np.cos(f['azimuth']), 0, np.sin(f['azimuth'])])
        (x0, y0), (x1, y1) = [((Q[v] - hinge) @ e, (Q[v] - hinge)[:, 1]) for Q in (closed, P)]
        turn = np.arctan2((b[v] * (x0 * y1 - y0 * x1)).sum(), (b[v] * (x0 * x1 + y0 * y1)).sum())
        c, s = np.cos(turn), np.sin(turn)
        R = np.eye(3) + (c - 1) * (np.outer(e, e) + np.outer([0, 1, 0], [0, 1, 0])) + s * (np.outer([0, 1, 0], e) - np.outer(e, [0, 1, 0]))
        folded[v] = hinge + (closed[v] - hinge) @ R.T
        folded_n[v] = closed_n[v] @ R.T
        hinges.append([*hinge.round(5).tolist(), round(f['azimuth'], 5), round(float(turn), 5)])
    print('rosa: petali', len(info), '- cerniere da', round(np.degrees(hinges[-1][4])), 'a', round(np.degrees(hinges[0][4])), 'gradi')

    length = np.array([f['length'] for f in info])[petal]
    width = np.array([f['width'] for f in info])[petal]
    sets = [dict(open=P, openN=N, closed=closed, closedN=closed_n, rest=folded, restN=folded_n, index=T, piece=petal,
                 param=np.c_[a / width, b / length, np.clip(edge / 0.25, 0, 1), np.clip(np.hypot(P[:, 0] - AXIS[0], P[:, 2] - AXIS[1]), 0, 1)])]
    for kind in ROSE_PARTS[1:]:  # gambo, foglie e spine stanno fermi
        Q, M, T, uv = meshes[kind]
        Q = (Q - center) * scale
        param = np.tile([0.0, 0, 1, 1], (len(Q), 1))
        if kind == 'leaf':
            flat = np.c_[read_leaves(Q, T, uv)]
            for longest in (0.03, 0.012):
                Q, M, T, flat = rounded(Q, M, T, flat, longest, among=(flat[T, 3] > 0.99).sum(1) > 1)
            Q = serrated(Q, M, T, flat[:, 1])
            param = np.c_[flat[:, :2], np.clip(flat[:, 2] / 0.06, 0, 1), np.zeros(len(Q))]
        n = len(Q)
        sets.append(dict(open=Q, openN=M, closed=Q, closedN=M, rest=Q, restN=M, index=T, piece=np.full(n, 255), param=param))
    first = np.cumsum([0] + [len(s['open']) for s in sets])
    arrays = {k: np.concatenate([s[k] for s in sets]) for k in sets[0] if k != 'index'}
    arrays['index'] = np.concatenate([s['index'] + o for s, o in zip(sets, first)])
    arrays['part'] = np.concatenate([np.full(len(s['open']), i) for i, s in enumerate(sets)]).astype(np.uint8)
    arrays['piece'] = arrays['piece'].astype(np.uint8)
    return dict(header={'rig': 'petals', 'parts': ROSE_PARTS, 'hinges': hinges, 'heart': [AXIS[0], 0.66, AXIS[1]]}, arrays=arrays)


# ---------------------------------------------------------------------------------------------

def write(name, entry, header, arrays):
    """Il file intermedio per bake.mjs: intestazione JSON e un blocco di numeri per ogni dato"""
    layout, blobs, offset = {}, [], 0
    for key, x in arrays.items():
        x = x if x.dtype == np.uint8 else x.astype(np.uint32 if key == 'index' else np.float32)
        raw = x.tobytes()
        raw += b'\0' * (-len(raw) % 8)
        layout[key] = {'type': x.dtype.name, 'length': int(x.size), 'offset': offset}
        blobs.append(raw)
        offset += len(raw)
    text = json.dumps({'name': name, 'credit': entry['credit'], **header, 'arrays': layout}).encode('ascii')
    text += b' ' * (-(len(text) + 4) % 8)
    path = os.path.join(CACHE, name + '.geo')
    with open(path, 'wb') as f:
        f.write(struct.pack('<I', len(text)) + text + b''.join(blobs))
    print(name, '->', os.path.relpath(path, ROOT), len(arrays['open']), 'vertici,', len(arrays['index']), 'triangoli')


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    names = sys.argv[1:] or list(FLOWERS)
    for name in names:
        write(name, FLOWERS[name], **{'hibiscus': build_hibiscus, 'rose': build_rose}[name](FLOWERS[name]))
    sys.stdout.flush()
    sys.exit(subprocess.run(['node', os.path.join(HERE, 'bake.mjs'), *names]).returncode)
