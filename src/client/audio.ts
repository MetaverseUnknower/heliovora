// Sound. Beds are global sources (non-global ones fall off from 1 m in the explorer): a cold wind in the dark while
// the star sleeps, its violet drone once awake, a warm chord when it burns gold again, and your engine while you fly.
// Every attack, hit and warning has a sound; the ones aimed at you are louder.
import { AudioSource, engine, Entity, Transform } from '@dcl/sdk/ecs'
import { Vector3 } from '@dcl/sdk/math'
import { SPAWN } from '../shared/formation'
import { RunEvent } from '../shared/run'
import { hudState } from './hudState'
import { bossView, mySeat } from './me'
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
export const SFX = { laser: A('laser.mp3'), boost: A('boost.mp3'), brake: A('brake.mp3'), roll: A('roll.mp3'), down: A('pod_eject.mp3'), lost: A('fanfare_pod_destroyed.mp3') }

export function setupAudio() {
  const wind = bed(S('void'))
  const drone = bed(S('star_bed'))
  const gold = bed(S('star_gold'))
  const engineBed = bed(A('engine_loop.wav'))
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
        sfx('won', 1)
        break
      case 'lost':
        sfx(SFX.lost, 0.9)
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
    fade(wind, awake || won ? 0 : 0.55)
    fade(drone, awake ? 0.45 + 0.3 * (1 - b!.hp / b!.maxHp) : 0)
    fade(gold, won ? 0.6 : 0)
    fade(engineBed, hudState.mode === 'pilot' || hudState.mode === 'copilot' ? 0.25 : 0)
    if (hudState.warn && hudState.warn !== warned) sfx('warn', 0.5)
    warned = hudState.warn
  })
}
