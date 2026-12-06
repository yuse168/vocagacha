"""art_src/vocalo/（Codex 作）を整えて public/skin/vocalo/ に WebP で書き出す。元の素材は触らない。
使い方: python scripts/make_skin_vocalo.py
- 透明部分の薄いごみ（アルファ 12 未満）を消し、中身の大きさに切り詰めて、スマホ向けの大きさに縮める。
"""
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'art_src' / 'vocalo'
OUT = ROOT / 'public' / 'skin' / 'vocalo'
OUT.mkdir(parents=True, exist_ok=True)


def prep(name, crop=True):
    im = Image.open(SRC / f'{name}.png').convert('RGBA')
    a = np.array(im)
    a[a[:, :, 3] < 12, 3] = 0
    im = Image.fromarray(a, 'RGBA')
    if crop:
        bb = im.getbbox()
        if bb:
            im = im.crop(bb)
    return im


def save(im, out, width=None, height=None, q=82, rgb=False):
    if width:
        im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    if height:
        im = im.resize((round(im.width * height / im.height), height), Image.LANCZOS)
    p = OUT / f'{out}.webp'
    (im.convert('RGB') if rgb else im).save(p, 'WEBP', quality=q, method=6)
    print(f'{p.name:22s} {im.width}x{im.height} {p.stat().st_size // 1024}KB')
    return p.stat().st_size


total = 0
total += save(prep('background-wave', crop=False), 'bg-wave', width=720, q=70, rgb=True)
total += save(prep('background-piano', crop=False), 'bg-piano', width=720, q=70, rgb=True)
for n in ['normal', 'miku', 'flower', 'teto', 'gumi', 'kagamine', 'ia', 'yuki']:
    total += save(prep(f'pack-{n}'), f'pack-{n}', width=480, q=80)
for n in ['n', 'r', 'hr', 'sr', 'ssr', 'ur', 'lr', 'god']:
    total += save(prep(f'frame-{n}'), f'frame-{n}', height=560, q=82)
total += save(prep('button-single'), 'btn-single', width=560, q=82)
total += save(prep('button-ten'), 'btn-ten', width=560, q=82)
total += save(prep('fragment-cyan'), 'note-cyan', height=96, q=85)
total += save(prep('fragment-magenta'), 'note-magenta', height=96, q=85)
total += save(prep('effect-wave'), 'fx-wave', width=720, q=78)
print(f'計 {total // 1024}KB')
