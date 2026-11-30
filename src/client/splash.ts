// The splash (shared/splash.ts): on arrival the camera circles out in space while you pick a language; then you fly
// a practice ship (client/practice.ts), with the briefing video one button away; then you're on the carrier's deck.
// The deck's Practice button brings you back.
import { engine, Entity, InputModifier, Material, MeshRenderer, Transform, UiCanvasInformation, VideoPlayer, videoEventsSystem } from '@dcl/sdk/ecs'
import { videoPlane } from '../shared/videoFit'
import { Quaternion, Vector3 } from '@dcl/sdk/math'
import { BRIEFING_SECONDS, BRIEFING_VIDEOS } from '../shared/briefings'
import { briefingOver, newBriefingWatch, watchBriefing } from '../shared/briefingEnd'
import { Lang } from '../shared/i18n'
import { splashOrbit, splashStep, SplashEvent, SplashState } from '../shared/splash'
import { hudState } from './hudState'
import { onEvent } from './net'
import { applySettings, settingsChanged } from './settings'
import { startPractice, stopPractice, whenCrashed, whenReady } from './practice'
import { t } from './lang'
import { placeCamera, useCamera } from './rig'

// you arrive on the carrier's deck (playtest: "start the player in the carrier"); the Flight Training booths there
// (hangar.ts) open practice, and the deck's language picker sets the language
export const splash = { state: { stage: 'done', lang: 'en' } as SplashState, video: 0 as Entity }
/** Called when training ends and you're back on the deck (hangar.ts puts you outside the booth you used). */
export const onTrainingDone = { cb: () => {} }
let t0 = Date.now()
let briefingStarted = 0
let watch = newBriefingWatch() // the briefing video's progress (shared/briefingEnd.ts)
// the briefing's screen: this far in front of the camera, this tall (16:9), filling about half the view's height
const SCREEN_D = 6

function go(e: SplashEvent) {
  const before = splash.state.stage
  splash.state = splashStep(splash.state, e)
  const now = splash.state.stage
  hudState.lang = splash.state.lang
  // the briefing video, when there is one for this language
  const url = BRIEFING_VIDEOS[splash.state.lang]
  const watching = now === 'briefing' && !!url
  hudState.videoState = -1
  briefingStarted = Date.now()
  watch = newBriefingWatch()
  if (watching) VideoPlayer.createOrReplace(splash.video, { src: url!, playing: true, loop: false, volume: 1, spatial: false })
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
    // the objective for everyone, the phone's controls under it on a phone (shared/arrival.ts)
    hudState.cardKey = 'arrival'
    hudState.cardUntil = Date.now() + (hudState.phone ? 16000 : 10000)
  } else if (now !== 'done' && before === 'done') begin()
}
// the language screen is the first visit's: picking a language plays the briefing in it, then the carrier (where you
// stand); with no briefing in that language, straight to the carrier
export function splashPick(lang: Lang) {
  splash.state = { ...splash.state, lang }
  hudState.lang = lang
  settingsChanged()
  fromDeck = true
  go(hasBriefing(lang) ? { kind: 'briefing' } : { kind: 'continue' })
}
/** The server says whether this is your first visit (once, on arrival): a first visit opens the language screen. */
let welcomed = false
export function onWelcome(first: boolean) {
  if (welcomed) return
  welcomed = true
  if (!first || hudState.mode !== 'hangar') return
  splash.state = { stage: 'language', lang: splash.state.lang }
  hudState.lang = splash.state.lang
  begin()
}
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
  onEvent((e) => {
    if (e.kind === 'welcome') {
      // your saved settings first (the language too), then a first visit's language screen; only the first welcome:
      // the server sends it again when asked or as you re-enter, and those shouldn't undo a change you've just made
      if (e.settings && !welcomed) {
        applySettings(e.settings)
        splash.state = { ...splash.state, lang: hudState.lang }
      }
      onWelcome(e.first)
    }
  })
  splash.video = engine.addEntity()
  Transform.create(splash.video, { scale: Vector3.Zero() })
  MeshRenderer.setPlane(splash.video)
  Material.setBasicMaterial(splash.video, { texture: Material.Texture.Video({ videoPlayerEntity: splash.video }) })
  // what the explorer says the briefing video is doing (playtest: the briefing screen showed no video at all): shown
  // under it while it isn't playing, and logged
  videoEventsSystem.registerVideoEventsEntity(splash.video, (e) => {
    hudState.videoState = e.state
    watch = watchBriefing(watch, e.state, Date.now())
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
    // the briefing over, a second after its running time, before the explorer starts it over (it loops it
    // whatever loop says; shared/briefingEnd.ts), or when it finishes or fails: on to the carrier, as the button would
    const len = BRIEFING_SECONDS[splash.state.lang]
    if (splash.state.stage === 'briefing' && hudState.video && len && briefingOver(watch, Date.now(), len, briefingStarted)) {
      go({ kind: 'continue' })
      return
    }
    const { pos, look } = splashOrbit((Date.now() - t0) / 1000)
    placeCamera(pos, look)
    // the briefing plays on a screen in the world, just in front of the camera (playtest: its state stayed -1: the
    // explorer never ran it). It only plays videos something in the world shows, ranked by size on screen, distance
    // and angle, and pauses any beyond 100 m (unity-explorer UpdateMediaPlayerPrioritizationSystem); the video entity
    // sat bare at the scene's origin, 770 m away, drawn only by the HUD
    const t = Transform.getMutable(splash.video)
    if (hudState.video) {
      const dir = Vector3.normalize(Vector3.subtract(Vector3.create(look.x, look.y, look.z), Vector3.create(pos.x, pos.y, pos.z)))
      // sized and placed to fill the video's place in the layout on this screen (shared/videoFit.ts)
      const canvas = UiCanvasInformation.getOrNull(engine.RootEntity)
      const p = videoPlane(canvas?.width || 1600, canvas?.height || 900, SCREEN_D)
      t.rotation = Quaternion.lookRotation(dir)
      const up = Vector3.rotate(Vector3.Up(), t.rotation)
      t.position = Vector3.add(Vector3.add(Vector3.create(pos.x, pos.y, pos.z), Vector3.scale(dir, SCREEN_D)), Vector3.scale(up, p.up))
      t.scale = Vector3.create(p.w, p.h, 1)
    } else t.scale = Vector3.Zero()
  })
}
