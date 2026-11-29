"""Cuts the briefing video together (playtest: "can we make the briefing video in english and when it's good we can
translate it into other languages/keyboards?"). Per language: the narration (tools/briefing_vo.py), the shots
(tools/blender/briefing.py, rendered by tools/briefing_shots.sh outside the scene's folder), the keyboard guide for the controls line
(assets/images/keyboard/<lang>.png, each key lighting as it's named), captions sentence by sentence as they're
spoken (word timings from ElevenLabs' speech-to-text, cached), music under it all. Writes
assets/videos/briefing_<lang>.mp4. Translating is a new <lang>.json (the same shots), its narration, and this.
Run: python3 tools/briefing.py en
"""
import json, os, re, subprocess, sys, tempfile, urllib.request, uuid
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
W, H, FPS = 1280, 720, 24
# the rendered shots live outside the scene's folder: writing ~1,700 frames inside it reloaded the preview over and over
FRAMES = os.environ.get('HELIOVORA_RENDER', os.path.expanduser('~/-Decentraland/.heliovora-render')) + '/briefing/frames'
PAD_IN = 0.4  # each line starts this long into its shot, and its shot runs this long past its end
FONTS = {'ja': '/System/Library/Fonts/ヒラギノ丸ゴ ProN W4.ttc', 'ko': '/System/Library/Fonts/AppleSDGothicNeo.ttc',
         'zh': '/Library/Fonts/Arial Unicode.ttf'}
FONT = '/System/Library/Fonts/Supplemental/Arial Bold.ttf'
GOLD, INK = (255, 205, 90), (235, 250, 255)
# the words in the controls line that name an action, and the keys they light
WORD_ACTIONS = {'mouse': ['mouse'], 'w': ['fwd'], 's': ['back'], 'a': ['rollL'], 'd': ['rollR'], '1': ['left'], 'one': ['left'],
                '3': ['right'], 'three': ['right'], 'space': ['up'], 'shift': ['down'], 'e': ['boost'], 'f': ['fire'],
                'click': ['click'], '4': ['dodge'], 'four': ['dodge'], '2': ['flip'], 'two': ['flip']}
# the same in the other languages' controls lines (each names its own keyboard guide's keys: art-src/briefing/<lang>.json)
WORD_ACTIONS_IN = {
    'es': {'ratón': ['mouse'], 'uno': ['left'], 'tres': ['right'], 'espacio': ['up'], 'mayús': ['down'], 'clic': ['click'], 'cuatro': ['dodge'], 'dos': ['flip']},
    'pt': {'e': [], 'turbo': ['boost'], 'um': ['left'], 'três': ['right'], 'espaço': ['up'], 'clique': ['click'], 'quatro': ['dodge'], 'dois': ['flip']},
    'fr': {'souris': ['mouse'], 'z': ['fwd'], 'q': ['rollL'], 'a': [], 'w': [], 'un': ['left'], 'trois': ['right'], 'espace': ['up'], 'maj': ['down'], 'clic': ['click'], 'quatre': ['dodge'], 'deux': ['flip']},
    'de': {'maus': ['mouse'], 'eins': ['left'], 'drei': ['right'], 'leertaste': ['up'], 'umschalt': ['down'], 'klick': ['click'], 'vier': ['dodge'], 'zwei': ['flip']},
    'ru': {'мышью': ['mouse'], 'мышь': ['mouse'], 'один': ['left'], 'три': ['right'], 'пробел': ['up'], 'клик': ['click'], 'четыре': ['dodge'], 'два': ['flip']},
    'zh': {'鼠标': ['mouse'], '一': ['left'], '三': ['right'], '空格键': ['up'], '点击': ['click'], '四': ['dodge'], '二': ['flip']},
    'ja': {'マウス': ['mouse'], 'スペース': ['up'], 'シフト': ['down'], 'クリック': ['click']},
    'ko': {'마우스': ['mouse'], '스페이스': ['up'], '시프트': ['down'], '클릭': ['click']},
}


def actions_of(lang, word):
    """The keys a spoken word names, in this language (its own words first, then the shared letters and digits)."""
    w = re.sub(r'[^\w]', '', word.lower())
    own = WORD_ACTIONS_IN.get(lang, {})
    if w in own:
        return own[w]
    # CJK speech-to-text runs words together: look for the language's key words inside it
    hits = [a for k, acts in own.items() if len(k) > 1 and k in w for a in acts]
    return hits or WORD_ACTIONS.get(w, [])


def words_of(lang, i, path):
    """Word timings for a narration line (ElevenLabs speech-to-text), cached beside it."""
    cache = path.replace('.mp3', '.words.json')
    if os.path.exists(cache):
        return json.load(open(cache))
    from callouts import api_key
    b = uuid.uuid4().hex
    body = (f'--{b}\r\nContent-Disposition: form-data; name="model_id"\r\n\r\nscribe_v1\r\n'
            f'--{b}\r\nContent-Disposition: form-data; name="file"; filename="a.mp3"\r\nContent-Type: audio/mpeg\r\n\r\n').encode() + open(path, 'rb').read() + f'\r\n--{b}--\r\n'.encode()
    r = urllib.request.Request('https://api.elevenlabs.io/v1/speech-to-text', data=body,
                               headers={'xi-api-key': api_key(), 'Content-Type': f'multipart/form-data; boundary={b}'})
    words = [{'text': w['text'], 'start': w['start'], 'end': w['end']} for w in json.load(urllib.request.urlopen(r, timeout=120))['words'] if w.get('type') == 'word']
    json.dump(words, open(cache, 'w'))
    return words


def sentences(text, words):
    """The line split into sentences, each with the time its first word is spoken."""
    parts = [p.strip() for p in re.split(r'(?<=[.!?。！？])\s*', text) if p.strip()]
    out, wi = [], 0
    for p in parts:
        n = max(1, len(p.split()))
        start = words[min(wi, len(words) - 1)]['start'] if words else 0
        out.append((start, p))
        wi += n
    return out


def font(lang, size):
    return ImageFont.truetype(FONTS.get(lang, FONT), size)


def caption(img, lang, text):
    """A sentence along the bottom, wrapped, on a soft dark band."""
    d = ImageDraw.Draw(img)
    f = font(lang, 34)
    cjk = any(ord(c) > 0x2e80 for c in text)
    words = list(text) if cjk else text.split()
    lines, cur = [], ''
    for w in words:
        t = (cur + ('' if cjk else ' ') + w).strip() if cur else w
        if d.textlength(t, font=f) > W - 200:
            lines.append(cur)
            cur = w
        else:
            cur = t
    lines.append(cur)
    lh = 44
    top = H - 40 - lh * len(lines)
    band = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(band).rectangle([0, top - 18, W, H], fill=(0, 0, 0, 150))
    band = band.filter(ImageFilter.GaussianBlur(14))
    img.alpha_composite(band)
    d = ImageDraw.Draw(img)
    for k, l in enumerate(lines):
        d.text((W / 2, top + k * lh + lh / 2), l, font=f, fill=INK, anchor='mm', stroke_width=2, stroke_fill=(0, 0, 0))


def keyboard_frame(lang, lit, bg):
    """The keyboard guide over the starfield, the named keys lit."""
    kb = Image.open(os.path.join(ROOT, 'assets', 'images', 'keyboard', f'{lang}.png')).convert('RGBA')
    src = open(os.path.join(ROOT, 'src', 'shared', 'keyboardLayout.ts')).read()
    boxes = json.loads(re.search(r'KEYBOARD_BOX[^=]*= (\{.*\})', src).group(1))
    k = (W - 80) / kb.width
    kb = kb.resize((int(kb.width * k), int(kb.height * k)), Image.LANCZOS)
    glow = Image.new('RGBA', kb.size, (0, 0, 0, 0))
    g = ImageDraw.Draw(glow)
    for a in lit:
        x0, y0, x1, y1 = [v * k for v in boxes[a]]
        col = (255, 150, 40, 200) if a in ('fire', 'dodge', 'flip', 'boost', 'click') else (90, 255, 255, 190)
        g.rounded_rectangle([x0 - 4, y0 - 4, x1 + 4, y1 + 4], 10, fill=col)
    glow = glow.filter(ImageFilter.GaussianBlur(3))
    out = bg.copy()
    out.alpha_composite(kb, (40, (H - kb.height) // 2 - 30))
    out.alpha_composite(glow, (40, (H - kb.height) // 2 - 30))
    return out


def main(lang):
    spec = json.load(open(os.path.join(ROOT, 'art-src', 'briefing', f'{lang}.json')))
    vo = os.path.join(ROOT, 'art-src', 'briefing', lang)
    lengths = json.load(open(os.path.join(vo, 'lengths.json')))
    frames_dir = FRAMES
    sky = Image.open(os.path.join(ROOT, 'assets', 'images', 'space-sky.jpg')).convert('RGBA')
    sky = sky.crop((0, 0, sky.width, sky.width * H // W)).resize((W, H)).point(lambda v: int(v * 0.55))
    tmp = tempfile.mkdtemp()
    n, starts = 0, []
    for i, (line, L) in enumerate(zip(spec['lines'], lengths)):
        mp3 = os.path.join(vo, f'{i:02d}.mp3')
        words = words_of(lang, i, mp3)
        sents = sentences(line['text'], words)
        count = round((L + 2 * PAD_IN) * FPS)
        starts.append(n / FPS)
        shot_frames = sorted(f for f in os.listdir(os.path.join(frames_dir, line['shot'])) if f.endswith('.png')) if line['shot'] != 'controls' else []
        for f in range(count):
            t = f / FPS - PAD_IN  # seconds into the narration
            if shot_frames:
                img = Image.open(os.path.join(frames_dir, line['shot'], shot_frames[min(f, len(shot_frames) - 1)])).convert('RGBA')
            else:
                lit = [a for w in words if w['start'] - 0.05 <= t <= w['start'] + 1.1 for a in actions_of(lang, w['text'])]
                img = keyboard_frame(lang, lit, sky)
            if i == 0 and f < 3 * FPS:  # the title over the opening
                d = ImageDraw.Draw(img)
                a = int(255 * min(1, f / 12, (3 * FPS - f) / 12))
                d.text((W / 2, 70), 'HELIOVORA', font=font('en', 64), fill=GOLD + (a,), anchor='mm', stroke_width=3, stroke_fill=(0, 0, 0, a))
            cur = [s for st, s in sents if st <= t]
            if cur and t <= L + 0.2:
                caption(img, lang, cur[-1])
            # a dip through black between shots
            fade = min(1, f / 6, (count - 1 - f) / 6)
            if fade < 1:
                img = Image.blend(Image.new('RGBA', (W, H), (0, 0, 0, 255)), img, max(0, fade))
            img.convert('RGB').save(os.path.join(tmp, f'{n:05d}.jpg'), quality=92)
            n += 1
        print('cut', line['shot'], count, 'frames', flush=True)
    total = n / FPS
    # the narration, each line PAD_IN into its shot, over the music
    inputs, filt = [], []
    for i, s in enumerate(starts):
        inputs += ['-i', os.path.join(vo, f'{i:02d}.mp3')]
        filt.append(f'[{i + 1}:a]adelay={int((s + PAD_IN) * 1000)}:all=1,volume=1.6[v{i}]')
    music = os.path.join(ROOT, 'assets', 'audio', 'Launch_Authorization.mp3')
    m = len(starts) + 1
    filt.append(f'[{m}:a]volume=0.22,afade=t=out:st={total - 3:.2f}:d=3,atrim=0:{total:.2f}[mus]')
    filt.append(''.join(f'[v{i}]' for i in range(len(starts))) + f'[mus]amix=inputs={len(starts) + 1}:normalize=0,loudnorm=I=-16:TP=-1.5[a]')
    # the translations stream from Galaxy Gardeners' media storage (tools/upload_media.cjs), so they're made outside the
    # scene (a file appearing in it reloads the preview); BRIEFING_OUT overrides
    out_dir = os.environ.get('BRIEFING_OUT') or (os.path.join(ROOT, 'assets', 'videos') if lang == 'en' else os.path.expanduser('~/-Decentraland/.heliovora-render/briefings'))
    os.makedirs(out_dir, exist_ok=True)
    out = os.path.join(out_dir, f'briefing_{lang}.mp4')
    os.makedirs(os.path.dirname(out), exist_ok=True)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-framerate', str(FPS), '-i', os.path.join(tmp, '%05d.jpg'), *inputs, '-i', music,
                    '-filter_complex', ';'.join(filt), '-map', '0:v', '-map', '[a]', '-c:v', 'libx264', '-preset', 'slow', '-crf', '24',
                    '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-c:a', 'aac', '-b:a', '128k', '-t', f'{total:.2f}', out], check=True)
    print('wrote', out, round(total, 1), 's', round(os.path.getsize(out) / 1e6, 1), 'MB')


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'en')
