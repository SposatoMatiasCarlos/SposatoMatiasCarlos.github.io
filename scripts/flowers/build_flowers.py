"""Prepara i dati dei fiori di particelle della Home (public/flowers/<nome>.bin).

Uso:   python scripts/flowers/build_flowers.py [hibiscus] [rose]
Serve: Python 3 con numpy (python -m pip install numpy)

Ogni fiore viene da un modello 3D con licenza libera, scaricato da Objaverse (la copia
pubblica dei modelli Sketchfab con licenza Creative Commons) e tenuto in scripts/flowers/.cache:
- hibiscus: "Blooming hibiscus time-lapse animation" di Zacxophone (CC BY 4.0), con lo
  scheletro e l'animazione della fioritura fatti dall'autore. Teniamo solo il fiore (niente
  vaso, terra e foglie).
- rose: "Rose" di Heliona (CC BY 4.0), un fiore aperto, fermo (un osso, un fotogramma): il
  bocciolo e l'apertura li fa il browser deformando lo spazio attorno al fiore.

Dal modello prendiamo dei punti a caso sulla superficie (fitti uguale ovunque, sul fiore aperto).
Per ognuno salviamo la posizione a riposo, la normale, la parte del fiore e le due ossa che lo
muovono; per ogni fotogramma della fioritura, la matrice di ogni osso. Il browser fa il resto
(vedi src/components/FlowerSpace). Le coordinate sono quelle del fiore aperto: centro
nell'origine, raggio dei petali 1, Y in alto; l'ibisco aperto guarda verso +Z.

Formato del file (little endian):
  uint32 lunghezza dell'intestazione JSON, intestazione JSON (UTF-8), spazi fino a multiplo di 4
  posizioni   uint16 x3 per punto (posMin + posSize * q / 65535)
  normali     int8 x3 + parte uint8, per punto
  ossa        uint8 osso0, uint8 osso1, uint8 peso dell'osso0 (0-255), uint8 distanza dal centro (0-255)
  matrici     float32 x12 (tre righe di una 4x4) per osso, per fotogramma
I punti sono in ordine casuale: i primi N sono un fiore intero, solo meno fitto.
"""
import json
import os
import struct
import sys
import urllib.request

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
CACHE = os.path.join(HERE, '.cache')
OUT = os.path.join(ROOT, 'public', 'flowers')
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
        'count': 180000,
    },
    'rose': {
        'file': 'glbs/000-111/6281bf3703584323bb4d8326f1f1b59d.glb',
        'credit': {
            'title': 'Rose',
            'author': 'Heliona',
            'url': 'https://sketchfab.com/3d-models/6281bf3703584323bb4d8326f1f1b59d',
            'license': 'CC BY 4.0',
        },
        'count': 180000,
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
# Punti sulla superficie

def tri_area(P, T):
    a, b, c = P[T[:, 0]], P[T[:, 1]], P[T[:, 2]]
    return 0.5 * np.linalg.norm(np.cross(b - a, c - a), axis=1)


def pick_triangles(areas, count, rng):
    """areas: [(area per triangolo, densità)] per parte → (parte, triangolo) di ogni punto"""
    allA = np.concatenate([a * d for a, d in areas])
    part = np.concatenate([np.full(len(a), i) for i, (a, _) in enumerate(areas)])
    local = np.concatenate([np.arange(len(a)) for a, _ in areas])
    k = rng.choice(len(allA), size=count, p=allA / allA.sum())
    r1 = np.sqrt(rng.random(count))
    r2 = rng.random(count)
    bary = np.stack([1 - r1, r1 * (1 - r2), r1 * r2], 1)
    return part[k], local[k], bary


def interp(V, T, tri, bary):
    return (V[T[tri]] * bary[:, :, None]).sum(1)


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
# Ibisco: scheletro e animazione dell'autore

HIBISCUS_PARTS = [  # mesh, nome, densità di punti rispetto all'area
    (0, 'petal', 1.0),
    (1, 'petal-inner', 1.0),
    (2, 'filament', 2.0),
    (3, 'stigma', 3.0),
    (4, 'column', 2.0),
    (5, 'anther', 2.5),
    (6, 'calyx', 0.9),
    (7, 'stalk', 0.7),
]


def build_hibiscus(entry, rng):
    g = Gltf(download(entry))
    anim = g.j['animations'][0]
    duration = max(float(g.accessor(s['input']).max()) for s in anim['samplers'])
    skin = g.j['skins'][0]
    joints = skin['joints']
    ibm = g.accessor(skin['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1)
    node_of_mesh = {n['mesh']: i for i, n in enumerate(g.j['nodes']) if 'mesh' in n}

    def skin_mats(t):
        w = g.world(animation_pose(g, t))
        return np.stack([w[j] @ ibm[k] for k, j in enumerate(joints)])

    prims = [g.primitive(m) for m, _, _ in HIBISCUS_PARTS]

    def skinned(prim, mats):
        P, N, T, J, W = prim
        W = W / W.sum(1, keepdims=True)
        M = sum(W[:, s, None, None] * mats[J[:, s]] for s in range(4))
        return np.einsum('vij,vj->vi', M, np.c_[P, np.ones(len(P))])[:, :3]

    end = skin_mats(duration)
    ends = [skinned(p, end) for p in prims]
    # Fiore aperto: asse dal calice agli stigmi, centro nei petali, raggio dei petali 1
    calyx = ends[6].mean(0)
    stigma = ends[3].mean(0)
    axis = normalize(stigma - calyx)
    petals = np.concatenate(ends[:2])
    center = petals.mean(0)
    rot = yaw_to(axis)
    ax = (rot[:3, :3] @ axis)
    rel = (rot[:3, :3] @ (petals - center).T).T
    radial = np.linalg.norm(rel - np.outer(rel @ ax, ax), axis=1)
    scale = 1 / np.percentile(radial, 95)
    C = canonical(center, scale, rot)
    print('ibisco: durata', round(duration, 3), 's, asse', axis.round(3), 'scala', round(scale, 2))

    areas = [(tri_area(E, p[2]), d) for E, p, (_, _, d) in zip(ends, prims, HIBISCUS_PARTS)]
    part, tri, bary = pick_triangles(areas, entry['count'], rng)
    n = len(part)
    rest = np.zeros((n, 3))
    nrm = np.zeros((n, 3))
    J = np.zeros((n, 12), np.int64)
    W = np.zeros((n, 12))
    open_pos = np.zeros((n, 3))
    for i, (P, N, T, Jv, Wv) in enumerate(prims):
        sel = part == i
        t = tri[sel]
        b = bary[sel]
        rest[sel] = interp(P, T, t, b)
        nrm[sel] = normalize(interp(N, T, t, b))
        open_pos[sel] = interp(ends[i], T, t, b)
        Wn = Wv / Wv.sum(1, keepdims=True)
        J[sel] = Jv[T[t]].reshape(-1, 12)
        W[sel] = (Wn[T[t]] * b[:, :, None]).reshape(-1, 12)
    j0, j1, w0 = top_two(J, W)
    # Distanza dal centro del fiore aperto, di traverso all'asse (per l'onda di luce)
    oc = (np.c_[open_pos, np.ones(n)] @ C.T)[:, :3]
    dist = np.clip(np.linalg.norm(oc[:, :2], axis=1), 0, 1)

    used = np.unique(np.r_[j0, j1])
    remap = np.zeros(len(joints), np.int64)
    remap[used] = np.arange(len(used))
    frames = 68
    mats = np.stack([C @ skin_mats(duration * k / (frames - 1))[used] for k in range(frames)])

    # Il bocciolo, all'inizio: dove sta e quanto è grande (per la telecamera)
    start = skin_mats(0.0)
    bud = np.concatenate([skinned(p, start) for p in prims[:2]])
    bud = (np.c_[bud, np.ones(len(bud))] @ C.T)[:, :3]
    info = {
        'budCenter': bud.mean(0).round(4).tolist(),
        'budRadius': float(np.percentile(np.linalg.norm(bud - bud.mean(0), axis=1), 95).round(4)),
        'pollenPart': 5,
    }
    return dict(rest=rest, normal=nrm, part=part, j0=remap[j0], j1=remap[j1], w0=w0, dist=dist,
                mats=mats, duration=duration, parts=[p[1] for p in HIBISCUS_PARTS], info=info)


# ---------------------------------------------------------------------------------------------
# Rosa: il fiore aperto, fermo. Il bocciolo e l'apertura li fa il browser deformando lo spazio
# attorno al fiore (vedi warp in src/components/FlowerSpace/shaders.js): stringe verso l'asse e
# solleva, sempre allo stesso modo per punti alla stessa distanza dall'asse, così i petali
# restano uno dentro l'altro e non si attraversano mai

ROSE_PARTS = [('petal', 1.0), ('stem', 0.8), ('leaf', 0.45)]


def build_rose(entry, rng):
    g = Gltf(download(entry))
    world = g.world()
    meshes = {'petal': [], 'stem': [], 'leaf': []}
    for ni, m in world.items():
        n = g.j['nodes'][ni]
        if 'mesh' not in n:
            continue
        name = n.get('name', '').lower()
        kind = 'petal' if 'petal' in name else 'stem' if 'stem' in name else 'leaf' if 'leaf' in name else None
        if kind is None:
            continue  # le spine sono troppo piccole per vedersi a punti
        P, N, T, _, _ = g.primitive(n['mesh'])
        Pw = (np.c_[P, np.ones(len(P))] @ m.T)[:, :3]
        Nw = normalize(N @ np.linalg.inv(m[:3, :3]))
        meshes[kind].append((Pw, Nw, T))

    def merge(lst):
        P = np.concatenate([x[0] for x in lst])
        N = np.concatenate([x[1] for x in lst])
        off = np.cumsum([0] + [len(x[0]) for x in lst])[:-1]
        T = np.concatenate([x[2] + o for x, o in zip(lst, off)])
        return P, N, T
    prims = [merge(meshes[k]) for k, _ in ROSE_PARTS]

    # Centro nei petali, raggio dei petali 1
    petals = prims[0][0]
    center = petals.mean(0)
    scale = 1 / np.percentile(np.linalg.norm((petals - center)[:, [0, 2]], axis=1), 95)
    C = canonical(center, scale)
    print('rosa: scala', round(scale, 2))

    areas = [(tri_area(pp[0], pp[2]), d) for pp, (_, d) in zip(prims, ROSE_PARTS)]
    part, tri, bary = pick_triangles(areas, entry['count'], rng)
    n = len(part)
    rest = np.zeros((n, 3))
    nrm = np.zeros((n, 3))
    for i, (Pp, Np, Tp) in enumerate(prims):
        sel = part == i
        rest[sel] = interp(Pp, Tp, tri[sel], bary[sel])
        nrm[sel] = normalize(interp(Np, Tp, tri[sel], bary[sel]))
    oc = (np.c_[rest, np.ones(n)] @ C.T)[:, :3]
    dist = np.clip(np.linalg.norm(oc[:, [0, 2]], axis=1), 0, 1)
    zero = np.zeros(n, np.int64)
    info = {'budCenter': [0, 0, 0], 'budRadius': 1, 'pollenPart': -1}  # il bocciolo lo calcola il browser
    return dict(rest=rest, normal=nrm, part=part, j0=zero, j1=zero, w0=np.ones(n), dist=dist,
                mats=C[None, None], duration=1.6, parts=[p[0] for p in ROSE_PARTS], info=info)


# ---------------------------------------------------------------------------------------------

def write(name, entry, d):
    n = len(d['rest'])
    order = np.random.default_rng(7).permutation(n)  # ordine casuale: i primi N sono un fiore intero
    rest = d['rest'][order]
    lo = rest.min(0)
    size = np.maximum(rest.max(0) - lo, 1e-9)
    q = np.round((rest - lo) / size * 65535).astype(np.uint16)
    nrm = np.round(d['normal'][order] * 127).astype(np.int8)
    part = d['part'][order].astype(np.uint8)
    skin = np.stack([d['j0'][order], d['j1'][order], np.round(d['w0'][order] * 255), np.round(d['dist'][order] * 255)], 1).astype(np.uint8)
    mats = d['mats'][:, :, :3, :].astype(np.float32)  # tre righe per matrice
    assert mats.shape[1] <= 256, 'troppe ossa per un byte'
    header = {
        'version': 1,
        'count': int(n),
        'bones': int(mats.shape[1]),
        'frames': int(mats.shape[0]),
        'duration': round(float(d['duration']), 4),
        'posMin': lo.round(6).tolist(),
        'posSize': size.round(6).tolist(),
        'parts': d['parts'],
        'credit': entry['credit'],
        **d['info'],
    }
    hj = json.dumps(header, ensure_ascii=False).encode('utf-8')
    hj += b' ' * ((4 - (len(hj) + 4) % 4) % 4)
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, name + '.bin')
    with open(path, 'wb') as f:
        f.write(struct.pack('<I', len(hj)))
        f.write(hj)
        f.write(q.tobytes())
        f.write(np.c_[nrm, part.view(np.int8)].astype(np.int8).tobytes())
        f.write(skin.tobytes())
        f.write(mats.tobytes())
    print(name, '->', os.path.relpath(path, ROOT), round(os.path.getsize(path) / 1e6, 2), 'MB,', n, 'punti,',
          header['bones'], 'ossa,', header['frames'], 'fotogrammi')


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    names = sys.argv[1:] or list(FLOWERS)
    for name in names:
        rng = np.random.default_rng(20261201)
        data = (build_hibiscus if name == 'hibiscus' else build_rose)(FLOWERS[name], rng)
        write(name, FLOWERS[name], data)
