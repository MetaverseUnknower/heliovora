"""Cockpit callouts in every language (playtest: "verbal callouts in different languages that sound like aeronautic
warning systems. Think 'Pull up! Pull up!'"). ElevenLabs speaks each line (voice: Ava, a calm synthetic female, the
classic warning-system voice; model eleven_multilingual_v2), then ffmpeg puts it through a cockpit radio: a narrow
voice band, a little overdrive, hard compression.

Writes assets/sounds/vo/<lang>/<key>.mp3 for every key in src/shared/callouts.ts CALLOUTS and every language in
i18n.ts. Skips files that exist (FORCE=1 redoes them; ONLY=en,fr limits the languages).
The API key is read from 1Password at run time (item "ElevenLabs API"); it's never written anywhere.
Run: python3 tools/callouts.py
"""
import json
import os
import subprocess
import sys
import urllib.request

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
OUT = os.path.join(ROOT, 'assets', 'sounds', 'vo')
RAW = os.path.join(ROOT, 'art-src', 'vo-raw')
VOICE = 'weA4Q36twV5kwSaTEL0Q'  # Ava - Female Robot or AI Assistant
MODEL = 'eleven_multilingual_v2'
OP_ITEM = '6gyfajwet34keizxm5uq3hd22e'  # 1Password: "ElevenLabs API"

# the game's own words for things (i18n.ts: tendril, rift, hull) in each language
LINES = {
    'en': {
        'caught': 'Caught! Break free! Break free!', 'tendril': 'Tendril! Evade! Evade!', 'plasma': 'Plasma! Break off! Break off!', 'hullCritical': 'Hull critical! Hull critical!',
        'down': 'Fighter down.', 'wingmate': 'Wingmate caught!', 'tooClose': 'Too close! Pull away! Pull away!',
        'inhale': 'Gravity surge! Thrust out!', 'boundary': 'Boundary! Turn back!', 'riftOpen': 'Rift open! Fire! Fire!',
        'starCritical': 'Star critical. Press the attack.', 'hullDamage': 'Hull damage.', 'outOfRange': 'Out of range.',
        'relaunch': 'Relaunch. Good hunting.', 'lastSpare': 'Last spare fighter.', 'inRange': 'Target in range.',
    },
    'es': {
        'caught': '¡Atrapado! ¡Libérate! ¡Libérate!', 'tendril': '¡Tentáculo! ¡Esquiva! ¡Esquiva!', 'plasma': '¡Plasma! ¡Sal de ahí! ¡Sal de ahí!', 'hullCritical': '¡Casco crítico! ¡Casco crítico!',
        'down': 'Caza derribado.', 'wingmate': '¡Compañero atrapado!', 'tooClose': '¡Demasiado cerca! ¡Aléjate! ¡Aléjate!',
        'inhale': '¡Oleada gravitatoria! ¡Acelera hacia fuera!', 'boundary': '¡Límite! ¡Da la vuelta!', 'riftOpen': '¡Grieta abierta! ¡Fuego! ¡Fuego!',
        'starCritical': 'Estrella crítica. Mantén el ataque.', 'hullDamage': 'Daño en el casco.', 'outOfRange': 'Fuera de alcance.',
        'relaunch': 'Relanzamiento. Buena caza.', 'lastSpare': 'Último caza de reserva.', 'inRange': 'Objetivo a tiro.',
    },
    'pt': {
        'caught': 'Capturado! Liberte-se! Liberte-se!', 'tendril': 'Tentáculo! Esquive! Esquive!', 'plasma': 'Plasma! Saia daí! Saia daí!', 'hullCritical': 'Casco crítico! Casco crítico!',
        'down': 'Caça abatido.', 'wingmate': 'Ala capturado!', 'tooClose': 'Perto demais! Afaste-se! Afaste-se!',
        'inhale': 'Onda gravitacional! Acelere para fora!', 'boundary': 'Limite! Dê a volta!', 'riftOpen': 'Fenda aberta! Fogo! Fogo!',
        'starCritical': 'Estrela crítica. Mantenha o ataque.', 'hullDamage': 'Dano no casco.', 'outOfRange': 'Fora de alcance.',
        'relaunch': 'Relançamento. Boa caçada.', 'lastSpare': 'Último caça reserva.', 'inRange': 'Alvo ao alcance.',
    },
    'fr': {
        'caught': 'Capturé ! Dégagez-vous ! Dégagez-vous !', 'tendril': 'Tentacule ! Esquivez ! Esquivez !', 'plasma': 'Plasma ! Sortez de là ! Sortez de là !', 'hullCritical': 'Coque critique ! Coque critique !',
        'down': 'Chasseur abattu.', 'wingmate': 'Ailier capturé !', 'tooClose': 'Trop près ! Dégagez ! Dégagez !',
        'inhale': 'Vague gravitationnelle ! Poussée vers l’extérieur !', 'boundary': 'Limite ! Faites demi-tour !', 'riftOpen': 'La faille est ouverte ! Feu ! Feu !',
        'starCritical': 'Étoile critique. Maintenez l’attaque.', 'hullDamage': 'Coque endommagée.', 'outOfRange': 'Hors de portée.',
        'relaunch': 'Relancement. Bonne chasse.', 'lastSpare': 'Dernier chasseur de réserve.', 'inRange': 'Cible à portée.',
    },
    'de': {
        'caught': 'Gefangen! Befreien! Befreien!', 'tendril': 'Tentakel! Ausweichen! Ausweichen!', 'plasma': 'Plasma! Raus da! Raus da!', 'hullCritical': 'Rumpf kritisch! Rumpf kritisch!',
        'down': 'Jäger abgeschossen.', 'wingmate': 'Flügelmann gefangen!', 'tooClose': 'Zu nah! Abdrehen! Abdrehen!',
        'inhale': 'Gravitationswelle! Schub nach außen!', 'boundary': 'Grenze! Umkehren!', 'riftOpen': 'Riss offen! Feuer! Feuer!',
        'starCritical': 'Stern kritisch. Angriff fortsetzen.', 'hullDamage': 'Rumpfschaden.', 'outOfRange': 'Außer Reichweite.',
        'relaunch': 'Neustart. Gute Jagd.', 'lastSpare': 'Letzter Ersatzjäger.', 'inRange': 'Ziel in Reichweite.',
    },
    'ru': {
        'caught': 'Захват! Вырывайся! Вырывайся!', 'tendril': 'Щупальце! Уклоняйся! Уклоняйся!', 'plasma': 'Плазма! Уходи! Уходи!', 'hullCritical': 'Корпус критический! Корпус критический!',
        'down': 'Истребитель сбит.', 'wingmate': 'Ведомый захвачен!', 'tooClose': 'Слишком близко! Отходи! Отходи!',
        'inhale': 'Гравитационный всплеск! Тяга наружу!', 'boundary': 'Граница! Разворот!', 'riftOpen': 'Разлом открыт! Огонь! Огонь!',
        'starCritical': 'Звезда на исходе. Продолжай атаку.', 'hullDamage': 'Повреждение корпуса.', 'outOfRange': 'Вне дальности.',
        'relaunch': 'Повторный вылет. Удачной охоты.', 'lastSpare': 'Последний запасной истребитель.', 'inRange': 'Цель в зоне поражения.',
    },
    'zh': {
        'caught': '被捕获！挣脱！挣脱！', 'tendril': '触手！闪避！闪避！', 'plasma': '等离子体！脱离！脱离！', 'hullCritical': '船体危急！船体危急！',
        'down': '战机被击落。', 'wingmate': '僚机被捕获！', 'tooClose': '太近了！拉开！拉开！',
        'inhale': '引力激增！向外推进！', 'boundary': '边界！掉头！', 'riftOpen': '裂隙打开！开火！开火！',
        'starCritical': '恒星濒危。继续进攻。', 'hullDamage': '船体受损。', 'outOfRange': '超出射程。',
        'relaunch': '重新出击。祝狩猎顺利。', 'lastSpare': '最后一架备用战机。', 'inRange': '目标进入射程。',
    },
    'ja': {
        'caught': '捕獲された！振りほどけ！振りほどけ！', 'tendril': '触手！回避！回避！', 'plasma': 'プラズマ！回避せよ！回避せよ！', 'hullCritical': '船体危険！船体危険！',
        'down': '戦闘機撃墜。', 'wingmate': '僚機が捕獲された！', 'tooClose': '近すぎる！離脱せよ！離脱せよ！',
        'inhale': '重力急上昇！外へ噴射！', 'boundary': '境界！引き返せ！', 'riftOpen': '裂け目が開いた！撃て！撃て！',
        'starCritical': '恒星、限界。攻撃を続けろ。', 'hullDamage': '船体損傷。', 'outOfRange': '射程外。',
        'relaunch': '再出撃。健闘を祈る。', 'lastSpare': '最後の予備機。', 'inRange': '目標、射程内。',
    },
    'ko': {
        'caught': '포획됐다! 벗어나라! 벗어나라!', 'tendril': '촉수! 회피! 회피!', 'plasma': '플라즈마! 이탈하라! 이탈하라!', 'hullCritical': '선체 위험! 선체 위험!',
        'down': '전투기 격추.', 'wingmate': '윙맨 포획!', 'tooClose': '너무 가깝다! 이탈하라! 이탈하라!',
        'inhale': '중력 급증! 바깥으로 추진!', 'boundary': '경계! 선회하라!', 'riftOpen': '균열 열림! 발사! 발사!',
        'starCritical': '항성 위험. 공격을 계속하라.', 'hullDamage': '선체 손상.', 'outOfRange': '사거리 밖.',
        'relaunch': '재출격. 행운을 빈다.', 'lastSpare': '마지막 예비 전투기.', 'inRange': '목표 사거리 안.',
    },
}
# the cockpit radio: a narrow voice band, a little grit, squeezed hard, a touch of the cabin
# the model sometimes leaves long pauses between words (7 s for "Tendril! Evade! Evade!") or before a line: cut the
# lead-in, and shorten any pause to a quarter second, before the radio
TIGHTEN = ('silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.03,'
           'silenceremove=stop_periods=-1:stop_threshold=-45dB:stop_duration=0.25:stop_silence=0.25,')
# quicker, so it gets its calls in (playtest: "it might need to speak faster"); pitch kept
QUICK = 'atempo=1.25,'
# a comms radio (playtest: "filter the voice a bit more so it sounds like it's coming through a radio"): a small
# speaker's band, driven into a hard clip, a little bit-crushed, squeezed; a bed of static under it, and a squelch of
# static as the mic keys on and off
MONO = 'aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=mono'
# (a beat of plain static after the squelch: straight after it, "Caught!" was heard as "Scott")
VOICE_CHAIN = (MONO + ',' + TIGHTEN + QUICK + 'adelay=90:all=1,highpass=f=500,lowpass=f=2800,volume=5,asoftclip=type=hard:threshold=0.55,'
         'acrusher=bits=9:mode=log:aa=1:mix=0.3,highpass=f=500,lowpass=f=2900,'
         'acompressor=threshold=-20dB:ratio=10:attack=3:release=60')
SQUELCH = MONO + ',bandpass=f=1900:width_type=h:w=2200'
RADIO_GRAPH = (f'[0:a]{VOICE_CHAIN}[v];[1:a]{SQUELCH}[on];[2:a]{SQUELCH}[off];[on][v][off]concat=n=3:v=0:a=1[c];'
               f'[3:a]{MONO},highpass=f=700,lowpass=f=4200[hiss];[c][hiss]amix=inputs=2:duration=first:weights=1 1:normalize=0,'
               'loudnorm=I=-14:TP=-1.5[out]')


def radio(raw, out):
    noise = lambda secs, amp, colour: ['-f', 'lavfi', '-i', f'anoisesrc=r=44100:c={colour}:a={amp}' + (f':d={secs}' if secs else '')]
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', raw, *noise(0.08, 0.3, 'white'), *noise(0.11, 0.25, 'white'),
                    *noise(None, 0.018, 'pink'), '-filter_complex', RADIO_GRAPH, '-map', '[out]', '-ac', '1', '-ar', '44100',
                    '-b:a', '64k', out], check=True)


def api_key():
    d = json.loads(subprocess.check_output(['op', 'item', 'get', OP_ITEM, '--format', 'json'], text=True))
    return next(f['value'] for f in d['fields'] if f.get('label') == 'credential')


def speak(key, text):
    body = json.dumps({
        'text': text, 'model_id': MODEL,
        'voice_settings': {'stability': 0.85, 'similarity_boost': 0.8, 'style': 0.0, 'use_speaker_boost': True, 'speed': 1.08},
    }).encode()
    req = urllib.request.Request(f'https://api.elevenlabs.io/v1/text-to-speech/{VOICE}?output_format=mp3_44100_128', data=body,
                                 headers={'xi-api-key': key, 'Content-Type': 'application/json', 'Accept': 'audio/mpeg'})
    return urllib.request.urlopen(req, timeout=60).read()


def main():
    only = [x for x in os.environ.get('ONLY', '').split(',') if x]
    force = os.environ.get('FORCE') == '1'
    cached = {}
    key = lambda: cached.setdefault('k', api_key())  # only asked for when something needs generating
    made = 0
    for lang, lines in LINES.items():
        if only and lang not in only:
            continue
        os.makedirs(os.path.join(OUT, lang), exist_ok=True)
        for name, text in lines.items():
            out = os.path.join(OUT, lang, f'{name}.mp3')
            if os.path.exists(out) and not force:
                continue
            # ElevenLabs' own take is kept (art-src, not shipped): changing the radio never costs another generation
            raw = os.path.join(RAW, lang, f'{name}.mp3')
            if not os.path.exists(raw) or os.environ.get('REGEN') == '1':
                os.makedirs(os.path.dirname(raw), exist_ok=True)
                audio = speak(key(), text)  # fetched first: a failed request must not leave an empty file behind
                with open(raw, 'wb') as f:
                    f.write(audio)
            radio(raw, out)
            made += 1
            print('made', lang, name, flush=True)
    # how long each line runs (its longest language), so the game never starts one over another
    lengths = {}
    for lang in LINES:
        for name in LINES[lang]:
            f = os.path.join(OUT, lang, f'{name}.mp3')
            if os.path.exists(f):
                d = float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]))
                lengths[name] = max(lengths.get(name, 0), round(d, 2))
    with open(os.path.join(ROOT, 'src', 'shared', 'calloutLengths.ts'), 'w') as f:
        f.write('// Generated by tools/callouts.py: each callout\'s longest recording, in seconds (callouts.ts waits it out).\n')
        f.write('export const CALLOUT_LENGTHS: Record<string, number> = ' + json.dumps(lengths, indent=2).replace('"', "'") + '\n')
    print('done,', made, 'new files')


if __name__ == '__main__':
    sys.exit(main())
