import { musicVolume } from '../shared/settings'
// Sound. Beds are global sources (non-global ones fall off from 1 m in the explorer): a cold wind in the dark while
// the star sleeps, its violet drone once awake, and your engine while you fly; and the music (shared/music.ts).
// Every attack, hit and warning has a sound; the ones aimed at you are louder.
import { AudioSource, engine, Entity, Transform } from '@dcl/sdk/ecs'
import { Vector3 } from '@dcl/sdk/math'
import { SPAWN } from '../shared/formation'
import { RunEvent } from '../shared/run'
import { hudState } from './hudState'
import { bossView, fighterViews, mySeat, phaseAge, runView } from './me'
import { duck, MUSIC, musicFor, Track } from '../shared/music'
import { COUNTDOWN_S } from '../shared/tuning'
import { onEvent } from './net'

const S = (n: string) => (n.includes('/') ? n : `assets/sounds/${n}.mp3`)
const A = (n: string) => `assets/audio/${n}`

function bed(src: string): Entity {
  const e = engine.addEntity()
  Transform.create(e, { position: Vector3.create(SPAWN.x, 2, 20) })
  AudioSource.create(e, { audioClipUrl: src, loop: true, playing: true, volume: 0, global: true })
  return e
}

const voices: Entity[] = []
let next = 0
/** Play a one-shot sound (a name in assets/sounds, or a full path). */
export function sfx(name: string, volume = 0.8) {
  if (!voices.length)
    for (let i = 0; i < 10; i++) {
      const e = engine.addEntity()
      Transform.create(e, { position: Vector3.create(SPAWN.x, 2, 20) })
      voices.push(e)
    }
  const e = voices[next++ % voices.length]
  AudioSource.createOrReplace(e, { audioClipUrl: S(name), playing: true, loop: false, volume, currentTime: 0, global: true })
}
/** A sound on a channel of its own (the cockpit voice, the carrier's jump): the shared voices above are reused every
 *  shot, and rapid fire cut a callout off within a second (playtest: it "never seems to say 'in range'"). A new
 *  sound on a channel replaces the one before on it. */
const channels: Record<string, Entity> = {}
export function play(channel: string, name: string, volume = 0.9) {
  if (!channels[channel]) {
    channels[channel] = engine.addEntity()
    Transform.create(channels[channel], { position: Vector3.create(SPAWN.x, 2, 20) })
  }
  AudioSource.createOrReplace(channels[channel], { audioClipUrl: S(name), playing: true, loop: false, volume, currentTime: 0, global: true })
}
export const SFX = { laser: A('laser.mp3'), down: A('pod_eject.mp3') }

export function setupAudio() {
  const wind = bed(S('void'))
  const drone = bed(S('star_bed'))
  const engineBed = bed(A('engine_loop.wav'))
  // the music (shared/music.ts): one source per track; the one that should play fades in, the rest fade out and stop
  const music = {} as Record<Track, Entity>
  for (const t of Object.keys(MUSIC) as Track[]) {
    const e = engine.addEntity()
    Transform.create(e, { position: Vector3.create(SPAWN.x, 2, 20) })
    AudioSource.create(e, { audioClipUrl: A(MUSIC[t].file), loop: MUSIC[t].loop, playing: false, volume: 0, global: true })
    music[t] = e
  }
  let playing: Track | null = null
  let ended: { kind: 'won' | 'lost'; at: number } | null = null
  const burn = bed(S('fx_burn'))
  // thrusters: the main engines' rumble and the manoeuvring jets' hiss, following what's firing; a puff as one kicks in
  const thrustBed = bed(S('fx_thrust'))
  const rcsBed = bed(S('fx_rcs'))
  // attitude jets: the same hiss, higher and lighter, while the mouse turns the ship
  const turnBed = bed(S('fx_rcs'))
  AudioSource.getMutable(turnBed).pitch = 1.7
  let wasFiring = new Set<string>()
  const alarm = bed(S('fx_lowhp'))
  let lastHull = 100
  let won = false

  onEvent((e: RunEvent) => {
    const seat = mySeat()
    const mine = (id: number) => !!seat && seat.fighterId === id
    switch (e.kind) {
      case 'wake':
        sfx('wake', 1)
        break
      case 'roar':
        sfx('roar', 0.9)
        break
      case 'telegraph':
        sfx('telegraph', mine(e.targetId) ? 0.9 : 0.3)
        break
      case 'grab':
        sfx('grab', mine(e.fighterId) ? 1 : 0.4)
        break
      case 'release':
        if (e.how === 'shot' || e.how === 'struggled') sfx('snap', mine(e.fighterId) ? 0.9 : 0.4)
        break
      case 'inhale':
        sfx('inhale', 0.9)
        break
      case 'flare':
        sfx('flare', 0.35)
        break
      case 'open':
        sfx('core_open', 0.7)
        break
      case 'blind':
        if (mine(e.fighterId)) sfx('blind', 1)
        break
      case 'launch':
        sfx('launch', 0.9)
        break
      case 'down':
        if (mine(e.fighterId)) sfx(SFX.down, 0.9)
        break
      case 'won':
        won = true
        ended = { kind: 'won', at: Date.now() } // the Victory music takes it from here
        break
      case 'lost':
        ended = { kind: 'lost', at: Date.now() } // the defeat sting takes it from here
        break
      case 'reset':
        won = false
        break
    }
  })

  let warned = ''
  engine.addSystem((dt) => {
    const b = bossView()
    const awake = !!b && !b.dormant && !won
    const k = Math.min(1, dt * 0.8)
    const fade = (e: Entity, want: number) => {
      const a = AudioSource.getMutable(e)
      a.volume = (a.volume ?? 0) + (want - (a.volume ?? 0)) * k
    }
    const onDeck = hudState.mode === 'hangar' || hudState.mode === 'none'
    const rv = runView()
    const seat = mySeat()
    const mine = seat ? fighterViews()[seat.fighterId] : undefined
    const track = musicFor({
      phase: rv?.phase ?? null,
      countdownLeftS: rv?.phase === 'countdown' ? COUNTDOWN_S - phaseAge() : Infinity,
      inFight: !onDeck || mine?.state === 'down',
      ended: ended ? { kind: ended.kind, ago: (Date.now() - ended.at) / 1000 } : null
    })
    if (track !== playing) {
      // a one-shot (launch, victory, defeat) starts from its top; the loops start if they aren't already going
      const a = AudioSource.getMutable(music[track])
      if (!MUSIC[track].loop || !a.playing) AudioSource.createOrReplace(music[track], { audioClipUrl: A(MUSIC[track].file), loop: MUSIC[track].loop, playing: true, volume: 0, currentTime: 0, global: true })
      playing = track
    }
    for (const t of Object.keys(MUSIC) as Track[]) {
      const a = AudioSource.getMutable(music[t])
      const top = musicVolume(MUSIC[t].volume, hudState.musicLevel) // the player's music setting
      const want = t === playing && !hudState.video ? duck(top, Date.now() < hudState.voiceUntil) : 0
      // in over ~1.5 s (the carrier music back in more gently after a defeat or a win), out over ~1.5 s
      const rate = want > (a.volume ?? 0) ? (t === 'deck' ? 0.35 : 0.7) : 0.7
      a.volume = Math.max(0, Math.min(top, (a.volume ?? 0) + Math.sign(want - (a.volume ?? 0)) * Math.min(Math.abs(want - (a.volume ?? 0)), dt * rate)))
      if (t !== playing && a.playing && (a.volume ?? 0) <= 0.001) a.playing = false
    }
    const j = hudState.jets
    const rcs = j ? Math.min(1, (j.port + j.starboard + j.belly + j.roof + j.rollRight + j.rollLeft) / 2) : 0
    const main = j ? Math.min(1, j.main + j.retro) : 0
    const quick = (e: Entity, want: number) => {
      const a = AudioSource.getMutable(e)
      a.volume = (a.volume ?? 0) + (want - (a.volume ?? 0)) * Math.min(1, dt * 10)
    }
    // quiet on purpose (playtest: "a lot more subtle, quieter? they're a lil annoying")
    quick(thrustBed, 0.18 * main)
    quick(rcsBed, 0.1 * rcs)
    const turn = hudState.turning
    quick(turnBed, 0.05 * Math.min(1, turn * 1.5))
    const firing = new Set(j ? Object.entries(j).filter(([, v]) => v > 0).map(([k]) => k) : [])
    for (const g of firing) if (!wasFiring.has(g) && g !== 'main') sfx('fx_puff', 0.12)
    wasFiring = firing
    fade(wind, awake || won || onDeck ? 0 : 0.55)
    // the star's drone sits under the battle music
    fade(drone, awake ? 0.25 + 0.2 * (1 - b!.hp / b!.maxHp) : 0)
    fade(engineBed, hudState.mode === 'pilot' || hudState.mode === 'copilot' ? 0.25 : 0)
    const flying = hudState.mode === 'pilot' || hudState.mode === 'copilot'
    // too close to the star: the hull sizzles; critical systems: the alarm while the hull is under 30%
    const burnVol = flying ? 0.75 * hudState.burn : 0
    const ab = AudioSource.getMutable(burn)
    ab.volume = (ab.volume ?? 0) + (burnVol - (ab.volume ?? 0)) * Math.min(1, dt * 6)
    AudioSource.getMutable(alarm).volume = flying && hudState.hull > 0 && hudState.hull < 30 ? duck(0.55, Date.now() < hudState.voiceUntil) : 0
    // something hit you: a clang through the hull on any sudden loss (the corona's slow burn has its own sound)
    if (flying && hudState.hull < lastHull - 4) sfx('fx_hurt', 0.8)
    lastHull = hudState.hull
    // a warning beep only for danger, not for every cue ("RIFT OPEN" has its own sound)
    if (hudState.warn && hudState.warn !== warned && hudState.warnTone === 'danger') sfx('warn', 0.5)
    warned = hudState.warn
  })
}
