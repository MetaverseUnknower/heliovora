"""The achievement badges (playtest: "can you make badges for each of the achievements and their pop-up?"), in the
icon set's family (tools/icons.py: an octagon frame round a line-art glyph on a 100×100 grid) but a medal: a gold double
frame on a deep violet face, the glyph glowing cyan. One per achievement (src/shared/achievements.ts):
  art-src/badges/<id>.svg                 the vector
  assets/images/badges/<id>.png           earned, 256 px (the pop-up card, the records wall)
  assets/images/badges/<id>-locked.png    not yet: a dim grey silhouette
  docs/previews/badges.png                a contact sheet, earned over locked
Run: DYLD_FALLBACK_LIBRARY_PATH=/opt/homebrew/lib python3 tools/badges.py
"""
import os
import sys

import numpy as np
from PIL import Image, ImageFilter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from icons import arc, octagon, raster, ray, shapes  # noqa: E402

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
SIZE = 512
OUT = 256
GOLD = '#ffd36b'
LINE = '#eafffa'
GLOW = (47, 230, 200)


def chevron(x, y, s=1.0, down=False):
    """A fighter seen from above: a dart with swept wings, nose up (or down)."""
    d = -1 if down else 1
    pts = [(0, -16), (11, 14), (0, 8), (-11, 14)]
    return 'M' + ' L'.join(f'{x + px * s:.1f} {y + py * s * d:.1f}' for px, py in pts) + ' Z'


def head(cx, cy, r, deg, size=8, spread=32):
    """An arrowhead at the end of a clockwise arc (y down) round (cx, cy), at `deg`."""
    import math
    a = math.radians(deg)
    tx, ty = cx + r * math.cos(a), cy + r * math.sin(a)
    hd = math.atan2(math.cos(a), -math.sin(a))  # the way a clockwise arc runs there
    out = []
    for s in (-1, 1):
        b = hd + math.pi + s * math.radians(spread)
        out.append(f'M{tx:.1f} {ty:.1f} L{tx + size * math.cos(b):.1f} {ty + size * math.sin(b):.1f}')
    return ' '.join(out)


GLYPHS = {
    'victory': ([ray(50, 50, 16, 30 if k % 2 == 0 else 23, k * 22.5) for k in range(16)], ['RING 50 50 10']),
    'untouched': (['M50 22 L72 30 Q72 60 50 79 Q28 60 28 30 Z', 'M40 50 L47.5 58 L61 42'], []),
    'bullseye': (['CIRCLE 50 50 27', 'CIRCLE 50 50 17', 'M50 37 Q57 50 50 63 Q43 50 50 37 Z'], []),
    'slingshot': (['M22 24 Q24 66 44 71 Q66 76 76 36', 'M76 36 L67.5 40 M76 36 L78.5 45'] + [ray(49, 45, 10.5, 14.5, d) for d in range(0, 360, 45)],
                  ['RING 49 45 6.5']),
    'lone': (['M50 77 L50 46', 'M50 58 Q33 57 29 41 Q46 40 50 58', 'M50 49 Q65 45 71 30 Q54 29 50 49', 'M35 77 L65 77'], []),
    'escape': (['M18 72 Q28 58 35 66 Q41 73 44 60', 'M56 44 Q59 31 67 37 Q75 43 82 28'] + [ray(50, 52, 6, 12, d) for d in (20, 110, 200, 290)], []),
    'wingmate': ([chevron(37, 50, 1.05), chevron(64, 56, 1.05)], []),
    'untouchable': ([chevron(50, 50, 1.1), arc(50, 50, 29, 200, 320), arc(50, 50, 29, 20, 140), head(50, 50, 29, 320), head(50, 50, 29, 140)], []),
    'kamikaze': ([arc(50, 95, 30, 200, 340), chevron(50, 44, 0.95, down=True), 'M35 21 L38 29 M65 21 L62 29 M50 18 L50 25']
                 + [ray(50, 95, 33, 41, d) for d in (215, 245, 270, 295, 325)], []),
}


def svg(name):
    paths, fills = GLYPHS[name]
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
  <defs><radialGradient id="face" cx="50%" cy="42%" r="60%"><stop offset="0" stop-color="#3a1670"/><stop offset="1" stop-color="#0a0f1e"/></radialGradient></defs>
  <path d="{octagon(5)}" fill="url(#face)"/>
  <path d="{octagon(5)}" fill="none" stroke="{GOLD}" stroke-width="2.6" stroke-linejoin="round"/>
  <path d="{octagon(10)}" fill="none" stroke="{GOLD}" stroke-width="1.1" stroke-linejoin="round" opacity="0.85"/>
  {shapes(paths, fills, LINE, 2.6)}
</svg>'''


def glyph_only(name):
    paths, fills = GLYPHS[name]
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">{shapes(paths, fills, LINE, 2.6)}</svg>'


def badge(name):
    base = raster(svg(name), SIZE)
    a = raster(glyph_only(name), SIZE).getchannel('A')
    out = base
    # the glyph's glow, over the face (inside the frame only)
    face = raster(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100"><path d="{octagon(10)}" fill="#fff"/></svg>', SIZE).getchannel('A')
    for radius, strength in ((SIZE * 0.03, 1.6), (SIZE * 0.01, 1.2)):
        halo = np.array(a.filter(ImageFilter.GaussianBlur(radius)), np.float32) * strength * (np.array(face, np.float32) / 255)
        layer = Image.new('RGBA', (SIZE, SIZE), GLOW + (0,))
        layer.putalpha(Image.fromarray(np.clip(halo, 0, 255).astype(np.uint8)))
        out = Image.alpha_composite(out, layer)
    glyph = raster(glyph_only(name), SIZE)
    out = Image.alpha_composite(out, glyph)
    return out.resize((OUT, OUT), Image.LANCZOS)


def locked(img):
    px = np.array(img, np.float32)
    lum = px[..., :3] @ np.array([0.3, 0.59, 0.11], np.float32)
    g = 30 + lum * 0.32
    px[..., 0] = g
    px[..., 1] = g * 1.04
    px[..., 2] = g * 1.12
    return Image.fromarray(np.clip(px, 0, 255).astype(np.uint8))


def main():
    names = list(GLYPHS)
    sheet = Image.new('RGBA', (OUT * len(names), OUT * 2), (14, 18, 24, 255))
    for k, name in enumerate(names):
        with open(os.path.join(ROOT, 'art-src', 'badges', f'{name}.svg'), 'w') as f:
            f.write(svg(name))
        b = badge(name)
        lk = locked(b)
        b.save(os.path.join(ROOT, 'assets', 'images', 'badges', f'{name}.png'), optimize=True)
        lk.save(os.path.join(ROOT, 'assets', 'images', 'badges', f'{name}-locked.png'), optimize=True)
        sheet.alpha_composite(b, (k * OUT, 0))
        sheet.alpha_composite(lk, (k * OUT, OUT))
    sheet.save(os.path.join(ROOT, 'docs', 'previews', 'badges.png'))
    print('wrote', len(names), 'badges')


if __name__ == '__main__':
    main()
