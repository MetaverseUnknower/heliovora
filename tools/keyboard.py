"""The practice flight's keyboard guide, drawn here (playtest: "can you create your own svg version of the keyboard
control guide and make it work for every language?"). One SVG per language (art-src/keyboard/<lang>.svg), rendered
to assets/images/keyboard/<lang>.png, 1600 × 800: a keyboard whose keys in use glow (cyan to move, orange to fight),
and panels naming what each does, in that language (the action names are i18n.ts's own act* strings, so the HUD's
"ROLL LEFT · A" line and the picture always agree). French gets AZERTY key caps (the explorer reads keys by
position, so the boxes are the same). Writes src/shared/keyboardLayout.ts: where every action's key sits in the
picture, for the HUD to light it.
Run: DYLD_FALLBACK_LIBRARY_PATH=/opt/homebrew/lib python3 tools/keyboard.py
"""
import json
import os
import re

import cairosvg

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
SVG_DIR = os.path.join(ROOT, 'art-src', 'keyboard')
PNG_DIR = os.path.join(ROOT, 'assets', 'images', 'keyboard')
W, H = 1600, 800
LANGS = ['en', 'es', 'pt', 'fr', 'de', 'ru', 'zh', 'ja', 'ko']
CYAN, ORANGE, DIM, INK = '#5ff0e6', '#ffa040', '#2a4a55', '#dffcff'
# cairo takes the first family it finds, so each script names one that has its characters
FONTS = {'ja': 'Hiragino Maru Gothic ProN', 'ko': 'Apple SD Gothic Neo', 'zh': 'Arial Unicode MS'}
FONT = 'Helvetica Neue'

# which physical key each action is (input.ts), and which actions are the fight's (orange)
ACTION_KEY = {'fwd': 'W', 'back': 'S', 'rollL': 'A', 'rollR': 'D', 'left': '2', 'right': '3', 'up': 'Space', 'down': 'Shift',
              'boost': 'E', 'fire': 'F', 'dodge': '4', 'flip': '1'}
FIGHT = {'fire', 'dodge', 'flip', 'boost', 'click'}
AZERTY = {'Q': 'A', 'W': 'Z', 'A': 'Q', 'Z': 'W', 'M': ',', ';': 'M'}
CAPS = {  # key caps per language where they differ from English
    'fr': {'Space': 'Espace', 'Shift': 'Maj', 'Mouse': 'Souris', 'Click': 'Clic'},
    'de': {'Space': 'Leertaste', 'Shift': 'Umschalt', 'Mouse': 'Maus', 'Click': 'Klick'},
    'es': {'Space': 'Espacio', 'Shift': 'Mayús', 'Mouse': 'Ratón', 'Click': 'Clic'},
    'pt': {'Space': 'Espaço', 'Mouse': 'Mouse', 'Click': 'Clique'},
    'ru': {'Click': 'Клик'}, 'zh': {'Click': '点击'}, 'ja': {'Click': 'クリック'}, 'ko': {'Click': '클릭'},
}
HEADINGS = {
    'en': ('NAVIGATION', 'COMBAT', 'MOUSE'), 'es': ('NAVEGACIÓN', 'COMBATE', 'RATÓN'), 'pt': ('NAVEGAÇÃO', 'COMBATE', 'MOUSE'),
    'fr': ('NAVIGATION', 'COMBAT', 'SOURIS'), 'de': ('NAVIGATION', 'KAMPF', 'MAUS'), 'ru': ('НАВИГАЦИЯ', 'БОЙ', 'МЫШЬ'),
    'zh': ('导航', '战斗', '鼠标'), 'ja': ('ナビゲーション', '戦闘', 'マウス'), 'ko': ('항법', '전투', '마우스'),
}


def i18n_actions():
    """The act* strings of every language, read from src/shared/i18n.ts."""
    src = open(os.path.join(ROOT, 'src', 'shared', 'i18n.ts'), encoding='utf-8').read()
    blocks = {'en': src[src.index('const en = {'):src.index('export const STRINGS')]}
    for l in LANGS[1:]:
        a = src.index(f'\n  {l}: {{\n')
        blocks[l] = src[a:src.index('\n  }', a + 5)]
    return {l: dict(re.findall(r"(act\w+): '([^']*)'", b)) for l, b in blocks.items()}


# ---- the keyboard: rows of (cap, width in keys)
U, G = 56, 6
ROWS = [
    [('Esc', 1)] + [(c, 1) for c in '1234567890'] + [('-', 1), ('=', 1), ('Bksp', 1.6)],
    [('Tab', 1.5)] + [(c, 1) for c in 'QWERTYUIOP'] + [('[', 1), (']', 1), ('\\', 1.1)],
    [('Caps', 1.8)] + [(c, 1) for c in 'ASDFGHJKL'] + [(';', 1), ("'", 1), ('Enter', 1.8)],
    [('Shift', 2.3)] + [(c, 1) for c in 'ZXCVBNM'] + [(',', 1), ('.', 1), ('/', 1), ('Shift ', 2.3)],
    [('Ctrl', 1.4), ('Alt', 1.4), ('Space', 7.4), ('Alt ', 1.4), ('Ctrl ', 1.4)],
]
KB_X, KB_Y = 40, 300


def key_rects():
    rects = {}
    for r, row in enumerate(ROWS):
        x = KB_X
        for cap, w in row:
            rects.setdefault(cap, (x, KB_Y + r * (U + G), x + w * U + (w - 1) * G, KB_Y + r * (U + G) + U))
            x += w * U + w * G
    return rects


def esc(s):
    return s.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')


def text(x, y, s, size, fill, anchor='start', weight=600):
    font = FONT if all(ord(ch) < 0x2e80 for ch in s) else CUR_FONT[0]
    return f'<text x="{x}" y="{y}" font-family="{font}" font-size="{size}" font-weight="{weight}" fill="{fill}" text-anchor="{anchor}" dominant-baseline="central">{esc(s)}</text>'


def fit(s, size, width):
    """A font size that keeps s within width (CJK counts double)."""
    n = sum(2 if ord(ch) > 0x2e80 else 1 for ch in s)
    return min(size, width / max(1, n * 0.68))  # bold capitals run wide (French overflowed at 0.56)


CUR_FONT = [FONT]


def draw(lang, acts):
    CUR_FONT[0] = FONTS.get(lang, FONT)
    caps = CAPS.get(lang, {})
    az = AZERTY if lang == 'fr' else {}
    face = lambda k: caps.get(k, az.get(k, k))
    rects = key_rects()
    used = {v: a for a, v in ACTION_KEY.items()}
    out = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">',
           '<defs><filter id="g" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="4" result="b"/>'
           '<feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>']
    # the keyboard's plate
    x1 = max(r[2] for r in rects.values()) + 20
    out.append(f'<rect x="{KB_X - 20}" y="{KB_Y - 20}" width="{x1 - KB_X + 20}" height="{5 * (U + G) + 34}" rx="18" fill="#06141a" fill-opacity="0.82" stroke="{CYAN}" stroke-opacity="0.55" stroke-width="2"/>')
    for cap, (a, b, c, d) in rects.items():
        k = cap.strip()
        act = used.get(k) if k in used and cap == k else None
        if k == 'Shift' and cap == 'Shift':
            act = 'down'
        col = ORANGE if act in FIGHT else CYAN if act else DIM
        fill = '#0b2a30' if act else '#081a20'
        f = ' filter="url(#g)"' if act else ''
        out.append(f'<rect x="{a}" y="{b}" width="{c - a}" height="{d - b}" rx="8" fill="{fill}" stroke="{col}" stroke-width="{2.6 if act else 1.4}"{f}/>')
        label = face(k)
        size = fit(label, 22 if len(label) <= 2 else 15, (c - a) - 10)
        out.append(text((a + c) / 2, (b + d) / 2, label, size, INK if act else '#5d7f88', 'middle', 700 if act else 500))

    # the panels: what each key does, in this language
    def panel(x, y, w, h, title, colour, rows):
        out.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="16" fill="#06141a" fill-opacity="0.85" stroke="{colour}" stroke-width="2.4" filter="url(#g)"/>')
        out.append(text(x + 22, y + 30, title, fit(title, 26, w - 44), colour, 'start', 800))
        yy = y + 72
        for keys, name in rows:
            xx = x + 22
            for k in keys:
                lab = face(k)
                kw = max(44, 18 + 13 * sum(2 if ord(ch) > 0x2e80 else 1 for ch in lab))
                out.append(f'<rect x="{xx}" y="{yy - 19}" width="{kw}" height="38" rx="7" fill="#0b2a30" stroke="{colour}" stroke-width="2"/>')
                out.append(text(xx + kw / 2, yy, lab, 18, INK, 'middle', 700))
                xx += kw + 8
            out.append(text(xx + 8, yy, name, fit(name, 21, x + w - xx - 26), INK, 'start', 600))
            yy += 50

    t = lambda k: acts.get(k, k)
    nav = [(['W'], t('actThrust')), (['S'], t('actReverse')), (['A', 'D'], f"{t('actRollL')} / {t('actRollR')}"),
           (['2', '3'], f"{t('actStrafeL')} / {t('actStrafeR')}"), (['Space'], t('actUp')), (['Shift'], t('actDown'))]
    fight = [(['F'], t('actFire')), (['E'], t('actBoost')), (['4'], t('actDodge')), (['1'], t('actFlip'))]
    hd = HEADINGS[lang]
    panel(990, 40, 570, 360, hd[0], CYAN, nav)
    panel(990, 420, 570, 260, hd[1], ORANGE, fight)
    # the mouse: aim, and click to fire
    mx, my = 300, 40
    out.append(f'<rect x="{mx}" y="{my}" width="560" height="220" rx="16" fill="#06141a" fill-opacity="0.85" stroke="{CYAN}" stroke-width="2.4" filter="url(#g)"/>')
    out.append(text(mx + 22, my + 30, hd[2], fit(hd[2], 26, 300), CYAN, 'start', 800))
    bx, by = mx + 40, my + 62
    out.append(f'<rect x="{bx}" y="{by}" width="96" height="140" rx="48" fill="#0b2a30" stroke="{CYAN}" stroke-width="2.6" filter="url(#g)"/>')
    out.append(f'<path d="M{bx + 48} {by} L{bx + 48} {by + 58} M{bx} {by + 58} L{bx + 96} {by + 58}" stroke="{CYAN}" stroke-width="2"/>')
    out.append(f'<path d="M{bx + 6} {by + 54} L{bx + 6} {by + 44} Q{bx + 8} {by + 6} {bx + 46} {by + 3} L{bx + 46} {by + 54} Z" fill="{ORANGE}" fill-opacity="0.55"/>')
    out.append(text(bx + 130, by + 40, t('actAim'), fit(t('actAim'), 24, 360), INK))
    out.append(text(bx + 130, by + 95, f"{caps.get('Click', 'Click')}: {t('actFire')}", fit(t('actFire'), 22, 330), ORANGE))
    out.append('</svg>')
    boxes = {a: [round(v) for v in rects[k]] for a, k in ACTION_KEY.items()}
    boxes['mouse'] = [bx, by, bx + 96, by + 140]
    boxes['click'] = [bx, by, bx + 48, by + 58]
    return '\n'.join(out), boxes


def main():
    os.makedirs(SVG_DIR, exist_ok=True)
    os.makedirs(PNG_DIR, exist_ok=True)
    acts = i18n_actions()
    boxes = None
    labels = {}
    for lang in LANGS:
        svg, boxes = draw(lang, acts[lang])
        open(os.path.join(SVG_DIR, f'{lang}.svg'), 'w', encoding='utf-8').write(svg)
        cairosvg.svg2png(bytestring=svg.encode('utf-8'), write_to=os.path.join(PNG_DIR, f'{lang}.png'), output_width=W, output_height=H)
        caps = CAPS.get(lang, {})
        az = AZERTY if lang == 'fr' else {}
        labels[lang] = {a: caps.get(k, az.get(k, k)) for a, k in ACTION_KEY.items()}
        labels[lang].update({'mouse': caps.get('Mouse', 'Mouse'), 'click': caps.get('Click', 'Click')})
    with open(os.path.join(ROOT, 'src', 'shared', 'keyboardLayout.ts'), 'w') as f:
        f.write('// Generated by tools/keyboard.py: the practice keyboard pictures (assets/images/keyboard/<lang>.png), where each\n'
                "// action's key sits in them, and its key cap in each language.\n")
        f.write(f'export const KEYBOARD_SIZE = {{ w: {W}, h: {H} }}\n')
        f.write('export const KEYBOARD_BOX: Record<string, [number, number, number, number]> = ' + json.dumps(boxes) + '\n')
        f.write('export const KEYBOARD_CAPS: Record<string, Record<string, string>> = ' + json.dumps(labels, ensure_ascii=False) + '\n')
    print('drew', len(LANGS), 'keyboards')


if __name__ == '__main__':
    main()
