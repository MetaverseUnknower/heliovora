"""The Heliovora documentary (LIV-240; playtest: "i added a zip file with 40 slides pertaining to the Heliovora lore, so
you can start working on the long-format documentary that will play in the carrier"). Unknower's slides
(art-src/documentary/Heliovora_Slides, with their manifest's 45-minute rundown) narrated from the lore: each slide
held for its rundown time (longer if its narration needs it), the whole slide always on screen, growing slowly, a
spotlight picking out the detail the narration is on (no crop ever cuts its text), crossfading into the next;
narration only (the carrier's music plays in the scene).
  art-src/documentary/<lang>.json     the script: per slide, its narration and camera keyframes
  art-src/documentary/vo/<lang>/NN.mp3  the narration (ElevenLabs, cached: delete one to redo it)
Writes art-src/documentary/heliovora_<lang>[_ch<chapters>].mp4. It's long: it streams from a URL in the game.
Run: python3 tools/documentary.py en [chapters, e.g. 1 or 1-3]
"""
import json, os, subprocess, sys, urllib.request
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from callouts import api_key
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
DOC = os.path.join(ROOT, 'art-src', 'documentary')
SLIDES = os.path.join(DOC, 'Heliovora_Slides')
W, H, FPS = 1280, 720, 24
LEAD, TAIL, XFADE = 2.0, 2.0, 1.2
TITLE_S = 5.0
CRF = os.environ.get('CRF', '27')  # slow pans over still art: 21 made 23 MB a minute, too much to stream  # narration starts LEAD into a slide; TAIL of quiet after it; crossfade seconds


def speak(key, voice, text):
    body = json.dumps({'text': text, 'model_id': 'eleven_multilingual_v2',
                       'voice_settings': {'stability': 0.55, 'similarity_boost': 0.8, 'style': 0.2, 'use_speaker_boost': True, 'speed': 0.95}}).encode()
    req = urllib.request.Request(f'https://api.elevenlabs.io/v1/text-to-speech/{voice}?output_format=mp3_44100_128', data=body,
                                 headers={'xi-api-key': key, 'Content-Type': 'application/json', 'Accept': 'audio/mpeg'})
    return urllib.request.urlopen(req, timeout=180).read()


def duration(f):
    return float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]))


def smooth(u):
    return u * u * (3 - 2 * u)


def cam_at(keys, u):
    """Camera (cx, cy, zoom) at u (0..1 through the slide), eased between keyframes."""
    if u <= keys[0][0]:
        return keys[0][1:]
    for a, b in zip(keys, keys[1:]):
        if u <= b[0]:
            k = smooth((u - a[0]) / max(1e-6, b[0] - a[0]))
            return tuple(a[i] + (b[i] - a[i]) * k for i in (1, 2, 3))
    return keys[-1][1:]


def with_title_hold(keys, dur):
    """Every slide opens on its whole frame for TITLE_S, so its printed title is read before the camera moves (the
    pilot cut zoomed in at once and cropped them), then makes its moves in the time left."""
    hold = min(0.3, TITLE_S / dur)
    ease_in = 0.12  # of the rest: from the whole frame into the path's first view
    return [[0, 0.5, 0.5, 1.0], [hold, 0.5, 0.5, 1.0]] + [[hold + (1 - hold) * (ease_in + (1 - ease_in) * k[0]), *k[1:]] for k in keys]


_YY, _XX = np.mgrid[0:H, 0:W].astype(np.float32)


def view(img, cx, cy, zoom, u):
    """The whole slide, never cropped (playtest: "let's not zoom in on the slides in a way that cuts off text"):
    it grows slowly from 95% to the full frame on black, and where the script asks to look closer (zoom > 1) a soft
    spotlight picks out (cx, cy) and dims the rest, its titles and labels still all on screen."""
    k = 0.95 + 0.05 * u
    w, h = int(W * k), int(H * k)
    frame = Image.new('RGB', (W, H))
    frame.paste(img.resize((w, h), Image.BICUBIC), ((W - w) // 2, (H - h) // 2))
    look = max(0.0, min(1.0, (zoom - 1) / 0.8))
    if look <= 0.01:
        return frame
    px, py = (W - w) / 2 + cx * w, (H - h) / 2 + cy * h
    r = H * 0.62 / zoom
    d = np.hypot(_XX - px, _YY - py) / r
    dim = 1 - look * 0.62 * np.clip((d - 0.75) / 0.6, 0, 1)
    a = np.asarray(frame, np.float32) * dim[..., None]
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))


def chapters_of(arg):
    if not arg:
        return None
    a, _, b = arg.partition('-')
    return set(range(int(a), int(b or a) + 1))


def main(lang='en', chap=None):
    spec = json.load(open(os.path.join(DOC, f'{lang}.json')))
    manifest = {m['archive_path']: m for m in json.load(open(os.path.join(SLIDES, 'manifest.json')))}
    want = chapters_of(chap)
    slides = [s for s in spec['slides'] if want is None or manifest[s['path']]['chapter'] in want]
    vo_dir = os.path.join(DOC, 'vo', lang)
    os.makedirs(vo_dir, exist_ok=True)
    key = None
    plan, t = [], 0.0
    for s in slides:
        i = spec['slides'].index(s)
        mp3 = os.path.join(vo_dir, f'{i:02d}.mp3')
        if not os.path.exists(mp3):
            key = key or api_key()
            audio = speak(key, spec['voice'], s['text'])
            open(mp3, 'wb').write(audio)
            print('spoke', i, s['path'], flush=True)
        L = duration(mp3)
        d = max(manifest[s['path']]['duration_seconds'], L + LEAD + TAIL)
        plan.append({'s': s, 'mp3': mp3, 'start': t, 'dur': d, 'img': Image.open(os.path.join(SLIDES, s['path'])).convert('RGB')})
        t += d - XFADE
    total = t + XFADE
    print('slides', len(plan), 'minutes', round(total / 60, 2), flush=True)

    out = os.path.join(DOC, f'heliovora_{lang}' + (f'_ch{chap}' if chap else '') + '.mp4')
    silent = out.replace('.mp4', '.video.mp4')
    enc = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
                            '-c:v', 'libx264', '-preset', 'slow', '-crf', CRF, '-tune', 'film', '-pix_fmt', 'yuv420p', silent], stdin=subprocess.PIPE)
    frames = int(total * FPS)
    for n in range(frames):
        tt = n / FPS
        shown = [p for p in plan if p['start'] <= tt < p['start'] + p['dur']]
        layers = []
        for p in shown:
            u = (tt - p['start']) / p['dur']
            keys = with_title_hold(p['s'].get('cam') or [[0, 0.5, 0.5, 1.0], [1, 0.5, 0.5, 1.18]], p['dur'])
            im = view(p['img'], *cam_at(keys, u), u)
            # fade up from black at the very start, down at the very end; crossfade between slides
            a = min(1, (tt - p['start']) / XFADE) if p is not plan[0] else min(1, tt / 2)
            layers.append((im, a))
        frame = layers[0][0]
        for im, a in layers[1:]:
            frame = Image.blend(frame, im, a)
        if tt > total - 3:
            frame = Image.blend(Image.new('RGB', (W, H)), frame, max(0, (total - tt) / 3))
        if tt < 2:
            frame = Image.blend(Image.new('RGB', (W, H)), frame, tt / 2)
        enc.stdin.write(frame.tobytes())
        if n % (FPS * 30) == 0:
            print(f'  {tt / 60:.1f} min', flush=True)
    enc.stdin.close()
    enc.wait()

    # the narration, each line LEAD into its slide, over the music looped quietly beneath
    inputs, filt = [], []
    for k, p in enumerate(plan):
        inputs += ['-i', p['mp3']]
        filt.append(f'[{k + 1}:a]adelay={int((p["start"] + LEAD) * 1000)}:all=1[n{k}]')
    # narration only (playtest: "let's not add music to the documentary since that will be playing in the scene")
    filt.append(''.join(f'[n{k}]' for k in range(len(plan))) + f'amix=inputs={len(plan)}:normalize=0,apad,atrim=0:{total:.2f},loudnorm=I=-16:TP=-1.5[a]')
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', silent, *inputs, '-filter_complex', ';'.join(filt),
                    '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', '-t', f'{total:.2f}', out], check=True)
    os.remove(silent)
    print('wrote', out, round(total / 60, 2), 'min', round(os.path.getsize(out) / 1e6, 1), 'MB')


if __name__ == '__main__':
    main(*sys.argv[1:])
