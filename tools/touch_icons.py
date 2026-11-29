"""Labelled icons for the phone's on-screen buttons while flying (playtest on mobile: "the buttons need better
labeling"): FIRE (the big button), BOOST, DODGE and U-TURN, each a symbol over its word in the player's language
(src/shared/i18n.ts actFire / actBoost / actDodge / actFlip). Writes assets/images/touch/<lang>/<action>.png, 256 px
square on transparent, white with a dark outline so it reads on any button. Run: python3 tools/touch_icons.py"""
import json, math, os, subprocess, tempfile
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
OUT = os.path.join(ROOT, 'assets', 'images', 'touch')
FONTS = {'ja': '/System/Library/Fonts/ヒラギノ角ゴシック W6.ttc', 'ko': '/System/Library/Fonts/AppleSDGothicNeo.ttc',
         'zh': '/Library/Fonts/Arial Unicode.ttf'}
FONT = '/System/Library/Fonts/Supplemental/Arial Bold.ttf'
N, K = 256, 4  # drawn at 4x, scaled down smooth
INK, EDGE = (255, 255, 255, 255), (8, 16, 24, 230)
COLOR = {'fire': (255, 140, 60, 255), 'boost': (95, 240, 230, 255), 'dodge': (95, 240, 230, 255), 'uturn': (255, 160, 64, 255)}


def labels():
    """The four words in every language, from the game's own strings."""
    with tempfile.TemporaryDirectory() as d:
        js = os.path.join(d, 'i18n.cjs')
        subprocess.run([os.path.join(ROOT, 'node_modules', '.bin', 'esbuild'), os.path.join(ROOT, 'src', 'shared', 'i18n.ts'),
                        '--bundle', '--format=cjs', '--platform=node', f'--outfile={js}', '--log-level=error'], check=True)
        out = subprocess.check_output(['node', '-e', f"const {{STRINGS}}=require({json.dumps(js)});const o={{}};"
                                       "for(const[l,s]of Object.entries(STRINGS))o[l]={fire:s.actFire,boost:s.actBoost,dodge:s.actDodge,uturn:s.actFlip};"
                                       "console.log(JSON.stringify(o))"])
    return json.loads(out)


def stroke_line(d, pts, w, color):
    """A thick polyline with round joints, outlined: the outline first, then the line."""
    for col, ww in ((EDGE, w + 10 * K), (color, w)):
        d.line(pts, fill=col, width=ww, joint='curve')
        for x, y in (pts[0], pts[-1]):
            d.ellipse((x - ww / 2, y - ww / 2, x + ww / 2, y + ww / 2), fill=col)


def glyph(d, action, color):
    cx, cy, s = N * K / 2, N * K * 0.38, N * K * 0.22
    w = int(14 * K)
    if action == 'fire':  # a crosshair
        for col, ww in ((EDGE, w + 10 * K), (color, w)):
            d.ellipse((cx - s * 0.7, cy - s * 0.7, cx + s * 0.7, cy + s * 0.7), outline=col, width=ww)
        for a in range(4):
            dx, dy = math.cos(a * math.pi / 2), math.sin(a * math.pi / 2)
            stroke_line(d, [(cx + dx * s * 0.35, cy + dy * s * 0.35), (cx + dx * s * 1.05, cy + dy * s * 1.05)], w, color)
    elif action == 'boost':  # two chevrons, pointing up
        for k in (0, 1):
            y = cy + s * 0.55 - k * s * 0.75
            stroke_line(d, [(cx - s * 0.8, y + s * 0.2), (cx, y - s * 0.55), (cx + s * 0.8, y + s * 0.2)], w, color)
    elif action == 'dodge':  # a sidestep: an arrow right, with motion lines
        stroke_line(d, [(cx - s, cy), (cx + s * 0.9, cy)], w, color)
        stroke_line(d, [(cx + s * 0.35, cy - s * 0.55), (cx + s * 0.95, cy), (cx + s * 0.35, cy + s * 0.55)], w, color)
        stroke_line(d, [(cx - s * 0.9, cy - s * 0.5), (cx - s * 0.3, cy - s * 0.5)], int(w * 0.7), color)
        stroke_line(d, [(cx - s * 0.9, cy + s * 0.5), (cx - s * 0.3, cy + s * 0.5)], int(w * 0.7), color)
    else:  # a U-turn arrow
        r = s * 0.55
        arc = [(cx + r * math.cos(t), cy - s * 0.15 + r * math.sin(t)) for t in [math.pi * (1 + i / 24) for i in range(25)]]
        pts = [(cx + r, cy + s * 0.9)] + arc[::-1] + [(cx - r, cy + s * 0.75)]
        stroke_line(d, pts, w, color)
        hx, hy = cx - r, cy + s * 0.95
        stroke_line(d, [(hx - s * 0.45, hy - s * 0.45), (hx, hy), (hx + s * 0.45, hy - s * 0.45)], w, color)


def word(d, lang, text):
    """The word under the symbol, as large as fits the button's width."""
    path = FONTS.get(lang, FONT)
    size = 64 * K
    while size > 20 * K:
        f = ImageFont.truetype(path, size)
        box = d.textbbox((0, 0), text, font=f, stroke_width=5 * K)
        if box[2] - box[0] <= N * K * 0.86:
            break
        size -= 2 * K
    x = (N * K - (box[2] - box[0])) / 2 - box[0]
    y = N * K * 0.78 - (box[3] + box[1]) / 2
    d.text((x, y), text, font=f, fill=INK, stroke_width=5 * K, stroke_fill=EDGE)


def main():
    for lang, words in labels().items():
        os.makedirs(os.path.join(OUT, lang), exist_ok=True)
        for action, text in words.items():
            im = Image.new('RGBA', (N * K, N * K), (0, 0, 0, 0))
            d = ImageDraw.Draw(im)
            glyph(d, action, COLOR[action])
            word(d, lang, text)
            im.resize((N, N), Image.LANCZOS).save(os.path.join(OUT, lang, f'{action}.png'), optimize=True)
    print('wrote', OUT)


if __name__ == '__main__':
    main()
