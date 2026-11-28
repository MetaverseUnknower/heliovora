// The splash (shared/splash.ts): on arrival the camera circles out in space while you pick a language, then the
// briefing plays in it, then you're on the carrier's deck. The deck's Briefing button plays it again.
import { engine, Entity, InputModifier, Transform, VideoPlayer } from '@dcl/sdk/ecs'
import { BRIEFING_VIDEOS } from '../shared/briefings'
import { Lang } from '../shared/i18n'
import { splashOrbit, splashStep, SplashEvent, SplashState } from '../shared/splash'
import { hudState } from './hudState'
import { placeCamera, useCamera } from './rig'

export const splash = { state: { stage: 'language', lang: 'en' } as SplashState, video: 0 as Entity }
let t0 = Date.now()

function go(e: SplashEvent) {
  const before = splash.state.stage
  splash.state = splashStep(splash.state, e)
  hudState.lang = splash.state.lang
  const url = BRIEFING_VIDEOS[splash.state.lang]
  const watching = splash.state.stage === 'briefing' && !!url
  if (watching) VideoPlayer.createOrReplace(splash.video, { src: url!, playing: true, loop: false, volume: 1 })
  else if (VideoPlayer.has(splash.video)) VideoPlayer.deleteFrom(splash.video)
  hudState.video = watching
  if (splash.state.stage === 'done' && before !== 'done') {
    // on to the carrier: the camera and the avatar back to the player
    useCamera(false)
    InputModifier.deleteFrom(engine.PlayerEntity)
    hudState.mode = 'hangar'
    if (hudState.phone) {
      hudState.cardKey = 'phoneCard'
      hudState.cardUntil = Date.now() + 16000
    }
  } else if (splash.state.stage !== 'done' && before === 'done') begin()
}
export const splashPick = (lang: Lang) => go({ kind: 'pick', lang })
export const splashContinue = () => go({ kind: 'continue' })
export const splashReplay = () => go({ kind: 'replay' })
export const hasBriefing = (lang: Lang) => !!BRIEFING_VIDEOS[lang]

function begin() {
  hudState.mode = 'splash'
  InputModifier.createOrReplace(engine.PlayerEntity, { mode: InputModifier.Mode.Standard({ disableAll: true }) })
  useCamera(true)
}

export function setupSplash() {
  splash.video = engine.addEntity()
  Transform.create(splash.video, {})
  t0 = Date.now()
  begin()
  engine.addSystem(() => {
    if (hudState.mode !== 'splash') return
    const { pos, look } = splashOrbit((Date.now() - t0) / 1000)
    placeCamera(pos, look)
  })
}
