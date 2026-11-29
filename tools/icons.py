"""The icon set as vectors (playtest: "could you make svg versions of those icons and then redo the glow to make them
higher res"). Redrawn from the user's sheets (art-src/icons-sheet.png, icons-active-sheet.png): an octagon frame, double-lined,
round a line-art glyph, on a 100×100 grid.

Writes, for each icon:
  art-src/icons/<name>.svg         the vector, with its glow as an SVG filter (for anyone opening it)
  assets/images/icons/<name>.png   ready, 512 px: the glow rendered from the vector lines, not a bitmap's speckle
  assets/images/icons/<name>-on.png       active: brighter, the octagon filled
  ...-white.png / -on-white.png    white glow, for tinting in the world (the pads)
Only the icons the game uses are written to assets (USED); every SVG is kept.
Run: DYLD_FALLBACK_LIBRARY_PATH=/opt/homebrew/lib python3 tools/icons.py
"""
import io
import math
import os

import cairosvg
import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
SVG_DIR = os.path.join(ROOT, 'art-src', 'icons')
PNG_DIR = os.path.join(ROOT, 'assets', 'images', 'icons')
SIZE = 512
USED = {'pilot', 'copilot', 'hull', 'boost', 'dodge', 'spares', 'target', 'warning', 'radio', 'fighter'}
GLOW = (47, 230, 200)  # the sheet's cyan
LINE = '#eafffa'


def octagon(m):
    e = (100 - 2 * m) * 0.21  # chamfered corners, like the sheet's frames
    a, b = m, 100 - m
    return f'M{a + e:.2f} {a} L{b - e:.2f} {a} L{b} {a + e:.2f} L{b} {b - e:.2f} L{b - e:.2f} {b} L{a + e:.2f} {b} L{a} {b - e:.2f} L{a} {a + e:.2f} Z'


def ray(cx, cy, r0, r1, deg):
    a = math.radians(deg)
    return f'M{cx + r0 * math.cos(a):.2f} {cy + r0 * math.sin(a):.2f} L{cx + r1 * math.cos(a):.2f} {cy + r1 * math.sin(a):.2f}'


def arc(cx, cy, r, a0, a1):
    p0 = (cx + r * math.cos(math.radians(a0)), cy + r * math.sin(math.radians(a0)))
    p1 = (cx + r * math.cos(math.radians(a1)), cy + r * math.sin(math.radians(a1)))
    large = 1 if (a1 - a0) % 360 > 180 else 0
    return f'M{p0[0]:.2f} {p0[1]:.2f} A{r} {r} 0 {large} 1 {p1[0]:.2f} {p1[1]:.2f}'


# each glyph: (stroked paths, filled paths), drawn in y-down SVG space
GLYPHS = {
    'pilot': ([  # a pilot's seat in profile (the playtest called the three-quarter one "janky and bad")
        'M36 20 Q36 16 40.5 16 L46 16 Q50.5 16 50 20.5 L49.5 24 Q49 27 45.5 27 L40 27 Q36.5 27 36.3 23.5 Z',  # headrest
        'M37 31 Q37 29 39.5 29 L47.5 29 Q50.5 29 50.5 32 L52 58 Q52 61 49 61 L42 61 Q39 61 38.8 58 Z',  # backrest
        'M40.5 36 L48 36 M41 45 L48.8 45',  # its padding
        'M52 61 L71 61 Q76 61 76 65.5 Q76 70 71 70 L44 70 Q39.3 70 39.2 65.5 L39 61.5',  # the cushion, from under the backrest
        'M52 50 L66 50 Q69 50 69 53 L69 61',  # the armrest
        'M58 70 L58 79 M45 80 L71 80',  # the post and its base
    ], []),
    'copilot': ([  # a twin-barrelled turret on its plinth
        'M18 43 L44 43 M18 53 L44 53', 'M44 38 L62 38 L68 44 L68 58 L44 58 Z',
        'M50 58 L50 68 M60 58 L60 68', 'M40 68 L70 68 L74 76 L36 76 Z', 'M33 76 L77 76',
    ], ['CIRC 18 43 3.2', 'CIRC 18 53 3.2']),
    'fighter': ([
        'M50 16 L56 46 L54 74 L50 84 L46 74 L44 46 Z', 'M46 50 L20 60 L20 48 L44 44',
        'M54 50 L80 60 L80 48 L56 44', 'M20 42 L20 66 M80 42 L80 66', 'M50 30 L50 40',
    ], ['RING 38 56 4', 'RING 62 56 4']),
    'star': ([ray(50, 50, 17, 31, d) for d in range(0, 360, 45)], ['RING 50 50 11']),
    'boost': ([f'M{x} 34 L{x + 9} 34 L{x + 25} 50 L{x + 9} 66 L{x} 66 L{x + 16} 50 Z' for x in (22, 37, 52)], []),
    'hull': (['M50 19 L75 27 Q75 60 50 81 Q25 60 25 27 Z', 'M50 19 L50 81'], []),
    'repair': ([  # a spanner, slanted
        'M28 75 L30 77 Q33 79 36 76 L58 50 L55 47 L32 70 Q28 73 28 75 Z',
        'M57 49 Q52 38 59 31 Q64 26 71 27 L64 34 L66 40 L72 42 L78 35 Q79 43 73 48 Q66 54 57 49 Z',
    ], []),
    'launch': (['M50 20 L50 47', 'M27 60 L73 60 L81 77 L19 77 Z', 'M33 64 L67 64 L72 73 L28 73'], ['TRI 41 44 59 44 50 55']),
    'nav': ([arc(50, 50, 21, a + 12, a + 78) for a in (0, 90, 180, 270)] + [ray(50, 50, 15, 31, d) for d in (0, 90, 180, 270)] +
            ['M62 38 L42 50 L49 52 L51 59 Z'], []),
    'target': (['CIRCLE 50 50 18'] + [ray(50, 50, 8, 31, d) for d in (0, 90, 180, 270)], ['DOT 50 50 3.4']),
    'radar': (['CIRCLE 50 50 26', 'CIRCLE 50 50 17 0.5', 'M50 50 L67 33'], ['DOT 50 50 3', 'DOT 38 40 2.6', 'DOT 60 62 2.6']),
    'radio': (['M50 39 L39 81 M50 39 L61 81', 'M45.5 56 L54.5 56 M43 66 L57 66 M40.5 76 L59.5 76', 'M45.5 56 L57 66 M54.5 56 L43 66 M43 66 L59.5 76 M57 66 L40.5 76',
               arc(50, 35, 11, -50, 50), arc(50, 35, 17, -45, 45), arc(50, 35, 11, 130, 230), arc(50, 35, 17, 135, 225)], ['RING 50 35 3.6']),
    'spares': (['M22 44 L62 44 L62 77 L22 77 Z', 'M22 44 L35 31 L76 31 L62 44', 'M62 44 L76 31 L76 64 L62 77',
                'M30 37 L70 37 M26 41 L66 41', 'M22 52 L62 52 M22 69 L62 69', 'M66 53 L71 48 L71 55 L66 60 Z'], []),
    'dodge': (['M57 17 L33 54 L48 54 L41 83 L67 44 L52 44 L61 17 Z'], []),
    'warning': (['M50 21 L79 72 Q80 75 77 75 L23 75 Q20 75 21 72 Z', 'M50 39 L50 58'], ['DOT 50 66 3.2']),
    'crew': (['CIRCLE 50 37 7.5', 'M35 72 Q35 53 50 53 Q65 53 65 72 Z', 'CIRCLE 31 42 5.5', 'M18 71 Q18 57 31 57 Q37 57 40 61',
              'CIRCLE 69 42 5.5', 'M82 71 Q82 57 69 57 Q63 57 60 61'], []),
}


def shapes(paths, fills, stroke, width):
    out = []
    for p in paths:
        if p.startswith('CIRCLE'):
            parts = p.split()
            op = parts[4] if len(parts) > 4 else '1'
            out.append(f'<circle cx="{parts[1]}" cy="{parts[2]}" r="{parts[3]}" fill="none" stroke="{stroke}" stroke-width="{width}" opacity="{op}"/>')
        else:
            out.append(f'<path d="{p}" fill="none" stroke="{stroke}" stroke-width="{width}" stroke-linecap="round" stroke-linejoin="round"/>')
    for f in fills:
        kind, *v = f.split()
        if kind == 'DOT':
            out.append(f'<circle cx="{v[0]}" cy="{v[1]}" r="{v[2]}" fill="{stroke}"/>')
        elif kind == 'RING':
            out.append(f'<circle cx="{v[0]}" cy="{v[1]}" r="{v[2]}" fill="none" stroke="{stroke}" stroke-width="{width}"/>')
        elif kind == 'CIRC':
            out.append(f'<circle cx="{v[0]}" cy="{v[1]}" r="{v[2]}" fill="none" stroke="{stroke}" stroke-width="{width * 0.8}"/>')
        elif kind == 'TRI':
            out.append(f'<path d="M{v[0]} {v[1]} L{v[2]} {v[3]} L{v[4]} {v[5]} Z" fill="{stroke}" stroke="{stroke}" stroke-width="{width * 0.5}" stroke-linejoin="round"/>')
    return '\n  '.join(out)


def svg(name, glow_filter, fill_octagon=False, fill_opacity=0.32):
    paths, fills = GLYPHS[name]
    flt = ('<defs><filter id="glow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="1.6" result="b"/>'
           '<feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>') if glow_filter else ''
    g = ' filter="url(#glow)"' if glow_filter else ''
    bg = f'<path d="{octagon(10)}" fill="#2fe6c8" fill-opacity="{fill_opacity}"/>' if fill_octagon else ''
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
  {flt}{bg}
  <g{g}>
  <path d="{octagon(5)}" fill="none" stroke="{LINE}" stroke-width="1.3" stroke-linejoin="round"/>
  <path d="{octagon(9)}" fill="none" stroke="{LINE}" stroke-width="1.0" stroke-linejoin="round" opacity="0.8"/>
  {shapes(paths, fills, LINE, 2.3)}
  </g>
</svg>'''


def raster(src, size):
    return Image.open(io.BytesIO(cairosvg.svg2png(bytestring=src.encode(), output_width=size, output_height=size))).convert('RGBA')


def glowing(name, on, white):
    """The lines over a glow made from them: a wide soft halo and a tight bright one."""
    # in the world the white ones are tinted and lit, and a full fill became a pale glowing slab (playtest: "the icons for
    # the pilot pads light up a lil too bright"): there the fill is only a hint
    lines = raster(svg(name, False, fill_octagon=on, fill_opacity=0.1 if white else 0.32), SIZE)
    a = lines.getchannel('A')
    col = (255, 255, 255) if white else GLOW
    out = Image.new('RGBA', (SIZE, SIZE), (0, 0, 0, 0))
    for radius, strength in ((SIZE * 0.035, 0.9 if on else 0.6), (SIZE * 0.012, 1.0 if on else 0.8)):
        halo = np.array(a.filter(ImageFilter.GaussianBlur(radius)), np.float32) * strength * (2.2 if radius > 10 else 1.4)
        layer = Image.new('RGBA', (SIZE, SIZE), col + (0,))
        layer.putalpha(Image.fromarray(np.clip(halo, 0, 255).astype(np.uint8)))
        out = Image.alpha_composite(out, layer)
    tinted = lines
    if white:
        px = np.array(lines, np.float32)
        lum = px[..., :3].max(2)
        px[..., 0] = px[..., 1] = px[..., 2] = lum
        tinted = Image.fromarray(px.astype(np.uint8))
    return Image.alpha_composite(out, tinted)


def main():
    os.makedirs(SVG_DIR, exist_ok=True)
    os.makedirs(PNG_DIR, exist_ok=True)
    sheet = Image.new('RGBA', (SIZE * 8 // 2, SIZE * 4 // 2), (14, 18, 24, 255))
    for k, name in enumerate(GLYPHS):
        with open(os.path.join(SVG_DIR, f'{name}.svg'), 'w') as f:
            f.write(svg(name, True))
        with open(os.path.join(SVG_DIR, f'{name}-on.svg'), 'w') as f:
            f.write(svg(name, True, fill_octagon=True))
        ready, active = glowing(name, False, False), glowing(name, True, False)
        if name in USED:
            ready.save(os.path.join(PNG_DIR, f'{name}.png'), optimize=True)
            active.save(os.path.join(PNG_DIR, f'{name}-on.png'), optimize=True)
            if name in ('pilot', 'copilot'):
                glowing(name, False, True).save(os.path.join(PNG_DIR, f'{name}-white.png'), optimize=True)
                glowing(name, True, True).save(os.path.join(PNG_DIR, f'{name}-on-white.png'), optimize=True)
        r, c = divmod(k, 4)
        sheet.alpha_composite(ready.resize((SIZE // 2, SIZE // 2), Image.LANCZOS), (c * SIZE // 2, r * SIZE // 2))
        sheet.alpha_composite(active.resize((SIZE // 2, SIZE // 2), Image.LANCZOS), ((c + 4) * SIZE // 2, r * SIZE // 2))
    sheet.save(os.path.join(ROOT, 'docs', 'previews', 'icons.png'))
    print('wrote', len(GLYPHS), 'icons')


if __name__ == '__main__':
    main()
