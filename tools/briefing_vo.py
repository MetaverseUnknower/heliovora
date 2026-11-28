"""The briefing's narration (playtest: "can we make the briefing video in english and when it's good we can translate it"):
each line of art-src/briefing/<lang>.json spoken by ElevenLabs into art-src/briefing/<lang>/NN.mp3 (cached: delete a
file to redo it), and the lengths written to art-src/briefing/<lang>/lengths.json for the cut.
Run: python3 tools/briefing_vo.py en
"""
import json, os, subprocess, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from callouts import api_key
import urllib.request

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')


def speak(key, voice, text):
    body = json.dumps({'text': text, 'model_id': 'eleven_multilingual_v2',
                       'voice_settings': {'stability': 0.6, 'similarity_boost': 0.8, 'style': 0.15, 'use_speaker_boost': True}}).encode()
    req = urllib.request.Request(f'https://api.elevenlabs.io/v1/text-to-speech/{voice}?output_format=mp3_44100_128', data=body,
                                 headers={'xi-api-key': key, 'Content-Type': 'application/json', 'Accept': 'audio/mpeg'})
    return urllib.request.urlopen(req, timeout=120).read()


def main(lang):
    spec = json.load(open(os.path.join(ROOT, 'art-src', 'briefing', f'{lang}.json')))
    out = os.path.join(ROOT, 'art-src', 'briefing', lang)
    os.makedirs(out, exist_ok=True)
    key = None
    lengths = []
    for i, line in enumerate(spec['lines']):
        f = os.path.join(out, f'{i:02d}.mp3')
        if not os.path.exists(f):
            key = key or api_key()
            audio = speak(key, spec['voice'], line['text'])
            open(f, 'wb').write(audio)
            print('spoke', i, line['shot'], flush=True)
        d = float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]))
        lengths.append(round(d, 2))
    json.dump(lengths, open(os.path.join(out, 'lengths.json'), 'w'))
    print('lengths', lengths, 'total', round(sum(lengths), 1))


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'en')
