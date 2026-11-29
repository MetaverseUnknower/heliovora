// The splash (shared/splash.ts): on arrival the camera circles out in space while you pick a language; then you fly
// a practice ship (client/practice.ts), with the briefing video one button away; then you're on the carrier's deck.
// The deck's Practice button brings you back.
import { engine, Entity, InputModifier, Transform, VideoPlayer, videoEventsSystem } from '@dcl/sdk/ecs'
import { BRIEFING_VIDEOS } from '../shared/briefings'
import { Lang } from '../shared/i18n'
import { splashOrbit, splashStep, SplashEvent, SplashState } from '../shared/splash'
import { hudState } from './hudState'
import { startPractice, stopPractice, whenCrashed, whenReady } from './practice'
import { t } from './lang'
import { placeCamera, useCamera } from './rig'

// you arrive on the carrier's deck (playtest: "start the player in the carrier"); the Flight Training booths there
// (hangar.ts) open practice, and the deck's language picker sets the language
export const splash = { state: { stage: 'done', lang: 'en' } as SplashState, video: 0 as Entity }
/** Called when training ends and you're back on the deck (hangar.ts puts you outside the booth you used). */
export const onTrainingDone = { cb: () => {} }
let t0 = Date.now()

function go(e: SplashEvent) {
  const before = splash.state.stage
  splash.state = splashStep(splash.state, e)
  const now = splash.state.stage
  hudState.lang = splash.state.lang
  // the briefing video, when there is one for this language
  const url = BRIEFING_VIDEOS[splash.state.lang]
  const watching = now === 'briefing' && !!url
  hudState.videoState = -1
  if (watching) VideoPlayer.createOrReplace(splash.video, { src: url!, playing: true, loop: false, volume: 1 })
  else if (VideoPlayer.has(splash.video)) VideoPlayer.deleteFrom(splash.video)
  hudState.video = watching
  // the practice ship flies only while you're practising
  if (now === 'practice' && before !== 'practice') startPractice()
  if (now !== 'practice' && before === 'practice') stopPractice()
  if (now === 'done' && before !== 'done') {
    // on to the carrier: the camera and the avatar back to the player
    useCamera(false)
    InputModifier.deleteFrom(engine.PlayerEntity)
    hudState.mode = 'hangar'
    // from training you're put outside the booth you used; from the deck's BRIEFING button you stay where you were
    if (!fromDeck) onTrainingDone.cb()
    fromDeck = false
    if (hudState.phone) {
      hudState.cardKey = 'phoneCard'
      hudState.cardUntil = Date.now() + 16000
    }
  } else if (now !== 'done' && before === 'done') begin()
}
export const splashPick = (lang: Lang) => go({ kind: 'pick', lang })
export const splashBriefing = () => go({ kind: 'briefing' })
export const splashBack = () => go({ kind: 'back' })
export const splashContinue = () => go({ kind: 'continue' })
export const splashReplay = () => go({ kind: 'replay' })
export const hasBriefing = (lang: Lang) => !!BRIEFING_VIDEOS[lang]
// the briefing from the deck (playtest: "it still wasn't playing": arriving on the deck, the briefing was only reachable
// from the training screen): in the language the deck shows, and back to the deck where you stood
let fromDeck = false
export const briefingFromDeck = () => fromDeck
export function deckBriefing() {
  if (!hasBriefing(hudState.lang)) return
  fromDeck = true
  splash.state = { ...splash.state, lang: hudState.lang }
  go({ kind: 'briefing' })
}
/** Change language without leaving where you are (the practice screen's language row). */
export function splashLang(lang: Lang) {
  splash.state = { ...splash.state, lang }
  hudState.lang = lang
}

function begin() {
  hudState.mode = 'splash'
  InputModifier.createOrReplace(engine.PlayerEntity, { mode: InputModifier.Mode.Standard({ disableAll: true }) })
  useCamera(true)
}

export function setupSplash() {
  splash.video = engine.addEntity()
  Transform.create(splash.video, {})
  // what the explorer says the briefing video is doing (playtest: the briefing screen showed no video at all): shown
  // under it while it isn't playing, and logged
  videoEventsSystem.registerVideoEventsEntity(splash.video, (e) => {
    hudState.videoState = e.state
    console.log('[hollow star] briefing video', e.state, VideoPlayer.getOrNull(splash.video)?.src)
  })
  t0 = Date.now()
  hudState.mode = 'hangar'
  // through the ring at the carrier's bay: ready
  // into the sun: the blast, then back on the deck
  whenCrashed(() => go({ kind: 'continue' }))
  whenReady(() => {
    hudState.banner = t('ready')
    hudState.bannerIcon = ''
    hudState.bannerUntil = Date.now() + 3000
    go({ kind: 'continue' })
  })
  engine.addSystem(() => {
    // the orbit behind the language screen and the briefing; practice drives its own chase camera
    if (hudState.mode !== 'splash' || splash.state.stage === 'practice') return
    const { pos, look } = splashOrbit((Date.now() - t0) / 1000)
    placeCamera(pos, look)
  })
}
