"""Prepara il cielo della Home: la nebulosa viola con la Via Lattea (public/sky.webp), quanta luce
delle stelle passa attraverso la sua polvere (public/dust.webp) e la luce diffusa della galassia da
cui nasce il fiore (public/galaxy.webp).

    python scripts/sky/build_sky.py            calcola tutto (qualche minuto) e salva le immagini
    python scripts/sky/build_sky.py --encode   salva solo le immagini, dai pixel già calcolati

I pixel li calcolano bake_sky.mjs e bake_galaxy.mjs (Node), qui diventano immagini leggere: tengono
la radice della luce, così gli scuri hanno più livelli e le sfumature non fanno scalini. Nessuna usa
la trasparenza per tenerci altro: Safari moltiplica i colori per l'alfa e poi li divide, e dove è
bassa si rovinano. Le leggono sky.js e createDisc (flowerParts.js) in src/three/flower: quando ne
cambia una va cambiata anche la sua versione, in flowerData.js. Servono Node, numpy e Pillow.
"""

import json
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

HERE = Path(__file__).parent
PUBLIC = HERE.parents[1] / 'public'
PEAK = {'sky': 2.2, 'galaxy': 2}  # la luce che diventa bianco pieno


def pixels(name, channels):
    if '--encode' not in sys.argv:
        subprocess.run(['node', HERE / f'bake_{name}.mjs'], check=True)
    size = json.loads((HERE / '.cache' / f'{name}.json').read_text())
    data = np.fromfile(HERE / '.cache' / f'{name}.raw', np.float32).reshape(size['height'], size['width'], channels)
    return data, np.sqrt(np.clip(data / PEAK[name], 0, 1))


def picture(channel, blur=0.0):
    image = Image.fromarray((np.clip(channel, 0, 1) * 255 + 0.5).astype(np.uint8))
    return image.filter(ImageFilter.GaussianBlur(blur)) if blur else image


def save(image, name, **options):
    out = PUBLIC / f'{name}.webp'
    image.save(out, method=6, **options)
    print(f'{out.name}: {image.width}x{image.height}, {out.stat().st_size / 1024:.0f} KB')


def main():
    light = pixels('galaxy', 1)[1]
    save(picture(light[..., 0]).convert('RGB'), 'galaxy', quality=95)

    data, light = pixels('sky', 4)
    # I raggi partono sfalsati a caso: una sfocatura minima toglie la grana che resta
    save(Image.merge('RGB', [picture(light[..., k], 0.7) for k in range(3)]), 'sky', quality=95)
    # Ne legge un punto ogni stella: basta piccola
    dust = picture(data[..., 3], 0.7)
    save(dust.resize((dust.width // 4, dust.height // 4), Image.LANCZOS).convert('RGB'), 'dust', quality=60)


if __name__ == '__main__':
    main()
