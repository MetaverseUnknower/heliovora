// The HUD: hull, boost and roll, the carrier's reserve, the star's health, warnings, a centred card, the radar, and
// the white of the star's light when it blinds you.
import { engine, UiCanvasInformation } from '@dcl/sdk/ecs'
import { Color4 } from '@dcl/sdk/math'
import ReactEcs, { Label, ReactEcsRenderer, UiEntity } from '@dcl/sdk/react-ecs'
import { hudState as h } from './hudState'
import { t } from './lang'
import { LANGS } from '../shared/i18n'
import { leaveFighter } from './launch'
import { settingsChanged } from './settings'
import { canSwap, requestSwap, swapState } from './swap'
import { controlsFor } from '../shared/controlsList'
import { Key } from '../shared/i18n'
import { briefingFromDeck, deckBriefing, hasBriefing, splash, splashBack, splashBriefing, splashContinue, splashLang, splashPick, splashReplay } from './splash'
import { practice } from './practice'
import { keyboardFor } from '../shared/keyboard'
import { KEYBOARD_SIZE } from '../shared/keyboardLayout'
import { arrivalCard, cardLines } from '../shared/arrival'

const CYAN = Color4.create(0.3, 1, 0.9, 1)
const DIM = Color4.create(0, 0, 0, 0.45)
const GOLD = Color4.create(1, 0.75, 0.3, 1)
const VIOLET = Color4.create(0.75, 0.35, 1, 1)

/** One of the playtest icons (assets/images/icons, cut from the user's sheets); `on`: its glowing, active version. */
function Icon(props: { name: string; size: number; on?: boolean; tint?: Color4 }) {
  return (
    <UiEntity
      uiTransform={{ width: props.size, height: props.size, flexShrink: 0 }}
      uiBackground={{ textureMode: 'stretch', texture: { src: `assets/images/icons/${props.name}${props.on ? '-on' : ''}.png` }, color: props.tint ?? Color4.White() }}
    />
  )
}

const RED = Color4.create(1, 0.3, 0.3, 1)

/** The phone's font has Hangul but no Han characters (playtest screenshots: 中文 and 日本語 drawn as boxes), so on a
 *  phone Chinese and Japanese are named in Latin letters. */
type LangRow = (typeof LANGS)[number]
const HAN_FREE: Partial<Record<string, { label: string; name: string }>> = { zh: { label: 'ZH', name: 'Chinese (ZH)' }, ja: { label: 'JA', name: 'Japanese (JA)' } }
const langLabel = (l: LangRow) => (h.phone && HAN_FREE[l.code]?.label) || l.label
const langName = (l: LangRow) => (h.phone && HAN_FREE[l.code]?.name) || l.name

function Bar(props: { label: string; value: number; color: Color4; width: number; icon: string; on?: boolean; tint?: Color4 }) {
  return (
    <UiEntity uiTransform={{ flexDirection: 'row', alignItems: 'flex-end', margin: h.phone ? { bottom: 6 } : { right: 16 } }}>
      <Icon name={props.icon} size={34} on={props.on} tint={props.tint} />
      <UiEntity uiTransform={{ flexDirection: 'column', margin: { left: 6 } }}>
        <Label value={props.label} fontSize={13} color={props.color} uiTransform={{ height: 18 }} />
        <UiEntity uiTransform={{ width: props.width, height: 10, margin: { bottom: 4 } }} uiBackground={{ color: DIM }}>
          <UiEntity uiTransform={{ width: `${Math.max(0, Math.min(1, props.value)) * 100}%`, height: '100%' }} uiBackground={{ color: props.color }} />
        </UiEntity>
      </UiEntity>
    </UiEntity>
  )
}

function Radar() {
  const R = h.phone ? 90 : 135
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', position: h.phone ? { right: 16, top: 84 } : { right: 24, bottom: 24 }, width: R * 2, height: R * 2 }} uiBackground={{ color: Color4.create(0, 0.08, 0.08, 0.55) }}>
      <UiEntity uiTransform={{ positionType: 'absolute', position: { left: R - 1, top: 0 }, width: 2, height: R * 2 }} uiBackground={{ color: Color4.create(0.3, 1, 0.9, 0.15) }} />
      <UiEntity uiTransform={{ positionType: 'absolute', position: { left: 0, top: R - 1 }, width: R * 2, height: 2 }} uiBackground={{ color: Color4.create(0.3, 1, 0.9, 0.15) }} />
      <UiEntity uiTransform={{ positionType: 'absolute', position: { left: R - 4, top: R - 6 }, width: 8, height: 12 }} uiBackground={{ color: CYAN }} />
      {h.radar.map((b, i) => {
        const s = b.kind === 'star' ? 18 : b.kind === 'world' ? 14 : b.kind === 'home' ? 10 : b.kind === 'mate' ? 8 : 6
        const c = b.kind === 'star' ? (h.bossAwake ? VIOLET : Color4.create(0.5, 0.45, 0.55, 1))
          : b.kind === 'world' ? (h.worldSaved ? Color4.create(0.4, 1, 0.55, 1) : Color4.create(0.45, 0.5, 0.75, 1))
          : b.kind === 'home' ? Color4.create(1, 0.78, 0.35, 1)
          : b.kind === 'mate' ? CYAN : Color4.create(1, 0.4, 0.8, 1)
        return (
          <UiEntity
            key={`b${i}`}
            uiTransform={{ positionType: 'absolute', position: { left: R + b.x * R - s / 2, top: R - b.y * R - s / 2 }, width: s, height: s, borderRadius: s / 2 }}
            uiBackground={{ color: Color4.create(c.r, c.g, c.b, b.above > 0.3 || b.above < -0.3 ? 0.55 : 1) }}
          />
        )
      })}
    </UiEntity>
  )
}

const GOLD_HI = Color4.create(1, 0.8, 0.35, 1)
const BTN = Color4.create(0.05, 0.1, 0.14, 0.85)
const BTN_ON = Color4.create(0.2, 0.9, 0.85, 0.95)

function Button(props: { key?: string; text: string; on?: boolean; width: number; size?: number; onClick: () => void }) {
  return (
    <UiEntity
      uiTransform={{ height: (props.size ?? 16) * 2.4, width: props.width, margin: 6, justifyContent: 'center', alignItems: 'center' }}
      uiBackground={{ color: props.on ? BTN_ON : BTN }}
      onMouseDown={props.onClick}
    >
      {/* never wrapped: the label wrapped 'Español' and 'Português' before their accented letter (playtest) */}
      <Label value={props.text} fontSize={props.size ?? 16} textWrap="nowrap" textAlign="middle-center" uiTransform={{ width: '100%', height: '100%' }} color={props.on ? Color4.create(0.02, 0.05, 0.08, 1) : Color4.create(0.85, 0.95, 1, 1)} />
    </UiEntity>
  )
}

/** INVERTED AIM: pull back to climb or aim up (shared/settings.ts), for the pilot and the gunner, saved for you
 *  (playtest Nov 30: "give the players a button to turn on inverted aim while they're playing ... the setting should
 *  persist"). Lit while on. */
function InvertButton(props: { width: number; size: number }) {
  return <Button text={t('invertAim')} width={props.width} size={props.size} on={h.invertY} onClick={() => { h.invertY = !h.invertY; settingsChanged() }} />
}

/** The splash (client/splash.ts): pick a language over the orbiting view, then practice flight with your keyboard
 *  lighting up, the briefing one button away, then the carrier. */
function Splash() {
  const canvas = UiCanvasInformation.getOrNull(engine.RootEntity)
  const cw = canvas?.width ?? 1600
  const ch = canvas?.height ?? 900
  const st = splash.state
  const full = { positionType: 'absolute' as const, position: { left: 0, top: 0 }, width: '100%' as const, height: '100%' as const }
  if (st.stage === 'language')
    return (
      <UiEntity uiTransform={{ ...full, flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
        <Label value="HELIOVORA" fontSize={h.phone ? 40 : 64} color={GOLD_HI} uiTransform={{ height: h.phone ? 56 : 84 }} />
        <Label value={t('chooseLanguage')} fontSize={18} color={Color4.create(0.75, 0.9, 1, 1)} uiTransform={{ height: 40, margin: { bottom: 12 } }} />
        <UiEntity uiTransform={{ width: Math.min(cw - 32, 760), flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' }}>
          {LANGS.map((l) => (
            <Button key={l.code} text={langName(l)} width={h.phone ? 130 : 220} size={h.phone ? 16 : 20} on={h.lang === l.code} onClick={() => splashPick(l.code)} />
          ))}
        </UiEntity>
      </UiEntity>
    )
  if (st.stage === 'briefing') {
    return (
      <UiEntity uiTransform={{ ...full, flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', padding: { bottom: 16 } }}>
        {/* the video itself plays on a panel in the world that fills the screen above these (splash.ts, videoFit.ts),
            with VIDEO_BOTTOM_PX kept free for them */}
        {/* only a real failure is worth a word: the explorer sends this player no other events (it played with -1) */}
        {h.video && h.videoState === 1 ? <Label value={t('briefingFailed', { b: t('briefing') })} fontSize={16} color={Color4.create(1, 0.7, 0.45, 1)} uiTransform={{ margin: 8 }} /> : null}
        {!h.video ? <Label value="NO BRIEFING VIDEO" fontSize={16} color={Color4.create(1, 0.6, 0.4, 1)} uiTransform={{ margin: 8 }} /> : null}
        <UiEntity uiTransform={{ flexDirection: 'row' }}>
          {briefingFromDeck() ? null : <Button text={t('back')} width={180} size={18} onClick={splashBack} />}
          <Button text={t('toCarrier')} width={h.phone ? 220 : 320} size={18} on onClick={splashContinue} />
        </UiEntity>
      </UiEntity>
    )
  }
  // practice: your keyboard along the bottom, lighting up as you press
  const kb = keyboardFor(h.lang)
  const kw = Math.min(cw * 0.42, 760) // small enough that your ship (just above it) stays in view
  const k = kw / KEYBOARD_SIZE.w
  return (
    <UiEntity uiTransform={full}>
      <UiEntity uiTransform={{ positionType: 'absolute', position: { left: 0, top: 24 }, width: '100%', flexDirection: 'column', alignItems: 'center' }}>
        <Label value={t('practiceTitle')} fontSize={22} color={GOLD_HI} uiTransform={{ height: 30 }} />
        <Label value={t('practiceHint')} fontSize={15} color={Color4.create(0.75, 0.9, 1, 1)} uiTransform={{ height: 24 }} />
        <Label
          value={practice.doing ? `${t(practice.doing)}${!h.phone && practice.doingAction ? ` · ${kb.label[practice.doingAction]}` : ''}` : ''}
          fontSize={h.phone ? 26 : 34}
          color={Color4.create(0.45, 1, 0.92, 1)}
          uiTransform={{ height: 54, margin: { top: 16 } }}
        />
      </UiEntity>
      <UiEntity uiTransform={{ positionType: 'absolute', position: { top: '50%', left: '50%' }, width: 22, height: 22, margin: { left: -11, top: -11 } }}>
        <UiEntity uiTransform={{ positionType: 'absolute', position: { left: 10, top: 0 }, width: 2, height: 22 }} uiBackground={{ color: CYAN }} />
        <UiEntity uiTransform={{ positionType: 'absolute', position: { left: 0, top: 10 }, width: 22, height: 2 }} uiBackground={{ color: CYAN }} />
      </UiEntity>
      {!h.phone ? (
        <UiEntity
          uiTransform={{ positionType: 'absolute', position: { left: (cw - kw) / 2, bottom: 8 }, width: kw, height: (kw * KEYBOARD_SIZE.h) / KEYBOARD_SIZE.w }}
          uiBackground={{ texture: { src: kb.image }, textureMode: 'stretch' }}
        >
          {practice.lit.map((a) => {
            const [x0, y0, x1, y1] = kb.box[a]
            return (
              <UiEntity
                key={a}
                uiTransform={{ positionType: 'absolute', position: { left: x0 * k, top: y0 * k }, width: (x1 - x0) * k, height: (y1 - y0) * k }}
                uiBackground={{ color: a === 'fire' || a === 'dodge' || a === 'flip' || a === 'click' ? Color4.create(1, 0.6, 0.15, 0.55) : Color4.create(0.35, 1, 1, 0.5) }}
              />
            )
          })}
        </UiEntity>
      ) : null}
      {/* the way on: fly through the ring at the carrier's bay, or this big gold button (pulsing, so it can't be missed) */}
      <UiEntity uiTransform={{ positionType: 'absolute', position: { right: 24, top: 150 }, flexDirection: 'column', alignItems: 'flex-end', width: 360 }}>
        <UiEntity
          uiTransform={{ width: 340, height: 64, margin: 6, justifyContent: 'center', alignItems: 'center' }}
          uiBackground={{ color: Color4.create(1, 0.72, 0.2, 0.75 + 0.25 * Math.sin(Date.now() / 260)) }}
          onMouseDown={splashContinue}
        >
          <Label value={`▶  ${t('toCarrier')}`} fontSize={24} color={Color4.create(0.08, 0.04, 0, 1)} />
        </UiEntity>
        <Label value={t('ringHint')} fontSize={14} color={GOLD_HI} textAlign="middle-right" uiTransform={{ width: 340, height: 40 }} />
        <Label value={t('carrierDist', { m: practice.carrierM })} fontSize={16} color={GOLD_HI} textAlign="middle-right" uiTransform={{ width: 340, height: 24 }} />
        {hasBriefing(h.lang) ? <Button text={t('briefing')} width={260} size={16} onClick={splashBriefing} /> : null}
      </UiEntity>
      {!h.phone ? <Radar /> : null}
      {/* below the explorer's own panels (location top-left, tools top-right) */}
      <UiEntity uiTransform={{ positionType: 'absolute', position: { left: 70, top: 220 }, flexDirection: 'row', flexWrap: 'wrap', width: 300 }}>
        {LANGS.map((l) => (
          <Button key={l.code} text={langLabel(l)} width={langLabel(l).length > 2 ? 60 : 40} size={12} on={h.lang === l.code} onClick={() => splashLang(l.code)} />
        ))}
      </UiEntity>
      <UiEntity uiTransform={{ positionType: 'absolute', position: { left: 64, top: 310 } }}>
        <InvertButton width={200} size={12} />
      </UiEntity>
    </UiEntity>
  )
}

/** The deck's SETTINGS panel (playtest: "persistent settings for this and the language that people can set on the
 *  carrier"): music and callout volume, 0..10; the language is the bar's LANGUAGE panel. Saved for you (client/settings.ts). */
function SettingsPanel() {
  const row = (label: string, level: number, set: (n: number) => void) => (
    <UiEntity uiTransform={{ flexDirection: 'row', alignItems: 'center', margin: { bottom: 8 } }}>
      <Label value={label} fontSize={15} color={Color4.create(0.85, 0.95, 1, 1)} textAlign="middle-left" uiTransform={{ width: 150 }} />
      <Button text="−" width={44} size={16} onClick={() => set(Math.max(0, level - 1))} />
      <UiEntity uiTransform={{ flexDirection: 'row', margin: { left: 6, right: 6 } }}>
        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((k) => (
          <UiEntity key={k} uiTransform={{ width: 14, height: 22, margin: 2 }} uiBackground={{ color: k <= level ? Color4.create(0.3, 1, 0.9, 0.95) : Color4.create(0.1, 0.16, 0.2, 0.9) }} />
        ))}
      </UiEntity>
      <Button text="+" width={44} size={16} onClick={() => set(Math.min(10, level + 1))} />
    </UiEntity>
  )
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { left: 0, bottom: h.phone ? 160 : 70 }, width: '100%', justifyContent: 'center' }}>
      <UiEntity uiTransform={{ flexDirection: 'column', alignItems: 'center', padding: 16 }} uiBackground={{ color: Color4.create(0.02, 0.05, 0.08, 0.92) }}>
        {row(t('music'), h.musicLevel, (n) => { h.musicLevel = n; settingsChanged() })}
        {row(t('callouts'), h.voiceLevel, (n) => { h.voiceLevel = n; settingsChanged() })}
        {h.phone ? null : <UiEntity uiTransform={{ flexDirection: 'row', alignItems: 'center', margin: { bottom: 10 } }}>
          <Label value={t('mouseLabel')} fontSize={15} color={Color4.create(0.85, 0.95, 1, 1)} textAlign="middle-left" uiTransform={{ width: 150 }} />
          <Button text={h.invertY ? t('pullClimb') : t('pushClimb')} width={330} size={14} on={!h.invertY} onClick={() => { h.invertY = !h.invertY; settingsChanged() }} />
        </UiEntity>}
        <Button text={t('done')} width={160} size={14} on onClick={() => { h.settingsOpen = false }} />
      </UiEntity>
    </UiEntity>
  )
}

/** Where the toast goes: top right, but under practice's TO THE CARRIER panel during the splash, and on a phone in
 *  flight or practice along the bottom middle (top right is the phone's radar, the right edge its buttons). */
function toastAt(w: number) {
  const flying = h.mode === 'pilot' || h.mode === 'copilot'
  if (h.phone && (flying || h.mode === 'splash')) return { position: { bottom: 16, left: '50%' as const }, margin: { left: -w / 2 } }
  return { position: { top: h.mode === 'splash' ? 350 : flying ? 230 : 110, right: 24 } }
}

/** An achievement just earned (records.ts queues them): top right, clear of the star's bar and the banners, its badge
 *  (tools/badges.py) beside it. Yours: ACHIEVEMENT UNLOCKED, its name big in gold, how you earned it; someone else's:
 *  smaller, with their name. */
function Toast() {
  const c = h.toasts[0]
  const mine = c.mine
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', ...toastAt(mine ? 500 : 380), width: mine ? 500 : 380, flexDirection: 'row' }}>
      <UiEntity uiTransform={{ width: 6, height: '100%' }} uiBackground={{ color: mine ? GOLD : Color4.create(0.35, 0.95, 1, 1) }} />
      <UiEntity uiTransform={{ flexDirection: 'row', alignItems: 'center', padding: { left: 10, right: 14, top: 8, bottom: 8 }, flexGrow: 1 }} uiBackground={{ color: Color4.create(0.02, 0.05, 0.08, 0.92) }}>
      <UiEntity uiTransform={{ width: mine ? 92 : 60, height: mine ? 92 : 60, flexShrink: 0, margin: { right: 12 } }} uiBackground={{ textureMode: 'stretch', texture: { src: `assets/images/badges/${c.id}.png` } }} />
      <UiEntity uiTransform={{ flexDirection: 'column', flexGrow: 1 }}>
        <Label value={mine ? t('achUnlocked') : t('achBy', { name: c.who })} fontSize={mine ? 14 : 13} color={Color4.create(0.35, 0.95, 1, 1)} textAlign="middle-left" uiTransform={{ height: 20 }} />
        <Label value={t(`a_${c.id}` as Key)} fontSize={mine ? 28 : 20} color={GOLD} textAlign="middle-left" uiTransform={{ height: mine ? 38 : 28 }} />
        {mine ? <Label value={t(`d_${c.id}` as Key)} fontSize={14} color={Color4.create(0.85, 0.93, 1, 1)} textAlign="middle-left" textWrap="wrap" uiTransform={{ width: 360, height: 40 }} /> : null}
      </UiEntity>
      </UiEntity>
    </UiEntity>
  )
}

/** The deck's bar (playtest: "it should be Practice, Briefing, Settings, Language. where language can be expanded and
 *  changed rather than taking up so much space when we already saved their preference"): four buttons, one panel open
 *  at a time above them (SETTINGS: the volumes; LANGUAGE: the nine languages by name, the one you have lit). */
/** SWAP SEATS as a tag team (playtest: "One person makes the request, the other accepts"): it reads SWAP SEATS, then
 *  REQUEST SENT for the one who asked, and ACCEPT SWAP, lit, for their crewmate. */
function SwapButton(props: { width: number; size: number }) {
  const s = swapState()
  return <Button text={t(s === 'accept' ? 'swapAccept' : s === 'sent' ? 'swapSent' : 'swapButton')} width={props.width} size={props.size} on={s === 'accept'} onClick={requestSwap} />
}

function DeckBar() {
  const btn = (key: string, text: string, open: boolean, bg: Color4, fg: Color4, onClick: () => void) => (
    <UiEntity
      key={key}
      uiTransform={{ height: 30, width: 150, margin: { left: 4, right: 4 }, justifyContent: 'center', alignItems: 'center' }}
      uiBackground={{ color: open ? Color4.create(0.2, 0.9, 0.85, 0.95) : bg }}
      onMouseDown={onClick}
    >
      <Label value={text} fontSize={13} color={open ? Color4.create(0.02, 0.05, 0.08, 1) : fg} />
    </UiEntity>
  )
  const cur = LANGS.find((l) => l.code === h.lang)
  const current = cur ? langLabel(cur) : ''
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { left: 0, bottom: h.phone ? 110 : 24 }, width: '100%', flexDirection: 'row', justifyContent: 'center', alignItems: 'center' }}>
      {btn('practice', t('practice'), false, Color4.create(0.45, 0.25, 0.05, 0.9), GOLD_HI, () => { h.settingsOpen = false; h.langOpen = false; h.controlsOpen = false; splashReplay() })}
      {hasBriefing(h.lang) ? btn('briefing', t('briefing'), false, Color4.create(0.05, 0.3, 0.32, 0.9), Color4.create(0.6, 1, 0.95, 1), () => { h.settingsOpen = false; h.langOpen = false; h.controlsOpen = false; deckBriefing() }) : null}
      {btn('controls', t('controls'), h.controlsOpen, Color4.create(0.05, 0.1, 0.14, 0.85), Color4.create(0.85, 0.95, 1, 1), () => { h.controlsOpen = !h.controlsOpen; h.settingsOpen = false; h.langOpen = false })}
      {btn('settings', t('settings'), h.settingsOpen, Color4.create(0.05, 0.1, 0.14, 0.85), Color4.create(0.85, 0.95, 1, 1), () => { h.settingsOpen = !h.settingsOpen; h.langOpen = false; h.controlsOpen = false })}
      {btn('language', `${t('language')} · ${current}`, h.langOpen, Color4.create(0.05, 0.1, 0.14, 0.85), Color4.create(0.85, 0.95, 1, 1), () => { h.langOpen = !h.langOpen; h.settingsOpen = false; h.controlsOpen = false })}
    </UiEntity>
  )
}
/** The deck's CONTROLS panel (playtest: "a 'controls' tab that just shows the controls in the person's selected
 *  language"): the keyboard picture practice uses, in their language, beside the pilot's controls and the copilot's. */
function ControlsPanel() {
  if (h.phone)
    return (
      <UiEntity uiTransform={{ positionType: 'absolute', position: { left: 0, bottom: 160 }, width: '100%', justifyContent: 'center' }}>
        <UiEntity uiTransform={{ width: 640, padding: 14 }} uiBackground={{ color: Color4.create(0.02, 0.05, 0.08, 0.94) }}>
          <Label value={t('phoneCard')} fontSize={15} color={Color4.create(0.88, 0.95, 1, 1)} textAlign="middle-left" textWrap="wrap" uiTransform={{ width: '100%', height: 130 }} />
        </UiEntity>
      </UiEntity>
    )
  const kb = keyboardFor(h.lang)
  const canvas = UiCanvasInformation.getOrNull(engine.RootEntity)
  const kw = Math.min(((canvas?.width ?? 1600) - 120) * 0.45, 600)
  const rows = (seat: 'pilot' | 'copilot') =>
    controlsFor(h.lang, seat).map((r, i) => (
      <UiEntity key={`${seat}${i}`} uiTransform={{ flexDirection: 'row', height: 22 }}>
        <Label value={r.keys} fontSize={14} color={GOLD_HI} textAlign="middle-right" uiTransform={{ width: 150, margin: { right: 12 } }} />
        <Label value={r.action} fontSize={14} color={Color4.create(0.88, 0.95, 1, 1)} textAlign="middle-left" uiTransform={{ width: 300 }} />
      </UiEntity>
    ))
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { left: 0, bottom: h.phone ? 160 : 70 }, width: '100%', justifyContent: 'center' }}>
      <UiEntity uiTransform={{ flexDirection: 'row', alignItems: 'center', padding: 14 }} uiBackground={{ color: Color4.create(0.02, 0.05, 0.08, 0.94) }}>
        <UiEntity uiTransform={{ width: kw, height: (kw * KEYBOARD_SIZE.h) / KEYBOARD_SIZE.w, margin: { right: 16 } }} uiBackground={{ textureMode: 'stretch', texture: { src: kb.image } }} />
        <UiEntity uiTransform={{ flexDirection: 'column' }}>
          <Label value={t('pilot')} fontSize={16} color={GOLD_HI} textAlign="middle-left" uiTransform={{ height: 26, margin: { left: 162 } }} />
          {rows('pilot')}
          <Label value={t('copilot')} fontSize={16} color={GOLD_HI} textAlign="middle-left" uiTransform={{ height: 26, margin: { left: 162, top: 8 } }} />
          {rows('copilot')}
        </UiEntity>
      </UiEntity>
    </UiEntity>
  )
}
/** A small reminder of the controls, top right, only while flying (playtest: "the top right reminder should only be
 *  there during the flight"); desktop only (phones have their buttons on screen). */
function ControlsReminder() {
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { top: 12, right: 16 }, flexDirection: 'column', padding: { top: 6, bottom: 6, left: 10, right: 10 } }} uiBackground={{ color: Color4.create(0.02, 0.05, 0.08, 0.55) }}>
      {controlsFor(h.lang, h.mode === 'copilot' ? 'copilot' : 'pilot').map((r, i) => (
        <UiEntity key={`r${i}`} uiTransform={{ flexDirection: 'row', height: 16 }}>
          <Label value={r.keys} fontSize={11} color={GOLD_HI} textAlign="middle-right" uiTransform={{ width: 96, margin: { right: 8 } }} />
          <Label value={r.action} fontSize={11} color={Color4.create(0.85, 0.93, 1, 0.9)} textAlign="middle-left" uiTransform={{ width: 210 }} />
        </UiEntity>
      ))}
    </UiEntity>
  )
}

function LanguagePanel() {
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { left: 0, bottom: h.phone ? 160 : 70 }, width: '100%', justifyContent: 'center' }}>
      <UiEntity uiTransform={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', width: 560, padding: 12 }} uiBackground={{ color: Color4.create(0.02, 0.05, 0.08, 0.92) }}>
        {LANGS.map((l) => (
          <UiEntity
            key={l.code}
            uiTransform={{ height: 34, width: 168, margin: 4, justifyContent: 'center', alignItems: 'center' }}
            uiBackground={{ color: h.lang === l.code ? Color4.create(0.2, 0.9, 0.85, 0.9) : Color4.create(0.05, 0.1, 0.14, 0.9) }}
            onMouseDown={() => {
              h.lang = l.code
              settingsChanged()
              h.langOpen = false
            }}
          >
            <Label value={langName(l)} fontSize={15} color={h.lang === l.code ? Color4.create(0.02, 0.05, 0.08, 1) : Color4.create(0.85, 0.95, 1, 1)} />
          </UiEntity>
        ))}
      </UiEntity>
    </UiEntity>
  )
}

function Hud() {
  const now = Date.now()
  const bannerLines = now < h.bannerUntil ? h.banner.split('\n').length : 0
  const flying = h.mode === 'pilot' || h.mode === 'copilot'
  const blind = now < h.blindUntil ? (h.blindUntil - now) / h.blindMs : 0
  const white = Math.min(1, blind)
  const card = h.cardKey === 'arrival' ? arrivalCard(h.phone, (k) => t(k)) : h.cardKey ? t(h.cardKey) : h.card
  // the card's box fits its text as it wraps (a phone's root is narrower than its canvas: the safe area)
  const cardW = (UiCanvasInformation.getOrNull(engine.RootEntity)?.width ?? 1600) * (h.phone ? 0.43 : 0.5) - 24
  // the crosshair: gold on the open rift (fire!), violet on the star's crust, cyan with nothing in reach
  const reticle = now < h.hitFlashUntil || h.aim === 'rift' ? GOLD : h.aim === 'star' ? VIOLET : CYAN
  return (
    <UiEntity uiTransform={{ width: '100%', height: '100%', positionType: 'absolute' }}>
      {/* the star's heat: an orange haze closing in from the screen's edges as it burns you (shared/heat.ts; playtest:
          the hull fell with only a crackle to say why). Under everything else. */}
      {flying && h.burn > 0.02 ? (
        <UiEntity
          uiTransform={{ width: '100%', height: '100%', positionType: 'absolute' }}
          uiBackground={{ textureMode: 'stretch', texture: { src: 'assets/images/heat_vignette.png' }, color: Color4.create(1, 1, 1, 0.2 + 0.55 * Math.min(1, h.burn)) }}
        />
      ) : null}
      {flying ? (
        // centred along the bottom on desktop, clear of the chat (left) and the radar (right) (playtest)
        // phones: a column on the left under LEAVE / SWAP SEATS (a row along the top ran under the star's health bar)
        <UiEntity uiTransform={h.phone ? { positionType: 'absolute', position: { left: 12, top: 210 }, flexDirection: 'column', alignItems: 'flex-start' } : { positionType: 'absolute', position: { left: 0, bottom: 24 }, width: '100%', flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center' }}>
          <Bar icon="hull" label={t('hull', { n: Math.round(h.hull) })} value={h.hull / 100} color={h.hull < 30 ? RED : CYAN} width={180} tint={h.hull < 30 ? RED : undefined} on={h.hull < 30 && now % 600 < 300} />
          {h.mode === 'pilot' ? <Bar icon="boost" label={t('boost')} value={h.boost} color={CYAN} width={100} on={h.boost >= 0.999} /> : null}
          {h.mode === 'pilot' ? <Bar icon="dodge" label={h.rollReady >= 1 ? t('dodgeReady') : t('dodge')} value={h.rollReady} color={CYAN} width={70} on={h.rollReady >= 1} /> : null}
          <UiEntity uiTransform={{ flexDirection: 'row', alignItems: 'center' }}>
            <Icon name="spares" size={34} tint={GOLD} on={h.reserve > 0} />
            <Label value={`${t('spares')} ${'◆ '.repeat(Math.max(0, h.reserve))}`} fontSize={14} color={GOLD} uiTransform={{ height: 28, margin: { left: 6 } }} />
          </UiEntity>
        </UiEntity>
      ) : null}
      {flying && h.bossAwake ? (
        <UiEntity uiTransform={{ positionType: 'absolute', position: { top: 24, left: '30%' }, width: '40%', flexDirection: 'column', alignItems: 'center' }}>
          <Label value={t('bossName')} fontSize={14} color={VIOLET} uiTransform={{ height: 20 }} />
          <UiEntity uiTransform={{ width: '100%', height: 12 }} uiBackground={{ color: DIM }}>
            <UiEntity uiTransform={{ width: `${Math.max(0, h.bossHp) * 100}%`, height: '100%' }} uiBackground={{ color: VIOLET }} />
          </UiEntity>
        </UiEntity>
      ) : null}
      {flying ? <Radar /> : null}
      {/* leaving by holding Ctrl: a countdown you can see and stop (playtest: a fight was left at its very end) */}
      {flying && h.leaveHold > 0.2 ? (
        <UiEntity uiTransform={{ positionType: 'absolute', position: { top: '38%' }, width: '100%', flexDirection: 'column', alignItems: 'center' }}>
          <Label value={t('leaveHolding')} fontSize={22} color={Color4.create(1, 0.8, 0.4, 1)} />
          <UiEntity uiTransform={{ width: 360, height: 8, margin: { top: 6 } }} uiBackground={{ color: Color4.create(0.1, 0.1, 0.1, 0.7) }}>
            <UiEntity uiTransform={{ width: `${Math.round((1 - h.leaveHold) * 100)}%`, height: '100%' }} uiBackground={{ color: Color4.create(1, 0.75, 0.3, 1) }} />
          </UiEntity>
        </UiEntity>
      ) : null}
      {/* phones have no Ctrl to hold, and their cursor's never locked: a small way out, top left, always there aboard */}
      {(flying || h.mode === 'watch') && h.phone ? (
        <UiEntity uiTransform={{ positionType: 'absolute', position: { left: 12, top: 84 } }}>
          <Button text={t('leaveButton')} width={190} size={11} onClick={() => leaveFighter(3)} />
          {canSwap() ? <SwapButton width={190} size={11} /> : null}
          <InvertButton width={190} size={11} />
        </UiEntity>
      ) : null}
      {flying ? (
        // dead centre, where the explorer's own crosshair sits (it hides itself under a scene camera): shots go exactly
        // where the screen's centre points (aim.ts crosshairShot)
        <UiEntity uiTransform={{ positionType: 'absolute', position: { top: '50%', left: '50%' }, width: 22, height: 22, margin: { left: -11, top: -11 } }}>
          <UiEntity uiTransform={{ positionType: 'absolute', position: { left: 10, top: 0 }, width: 2, height: 22 }} uiBackground={{ color: reticle }} />
          <UiEntity uiTransform={{ positionType: 'absolute', position: { left: 0, top: 10 }, width: 22, height: 2 }} uiBackground={{ color: reticle }} />
        </UiEntity>
      ) : null}
      {h.mode === 'pilot' ? (
        // your speed, over the range readout (playtest): it's what a kamikaze does to the star; gold when it would hit hard
        <UiEntity uiTransform={{ positionType: 'absolute', position: h.phone ? { right: 16, top: 84 + 180 + 6 + 32 } : { right: 24, bottom: 24 + 270 + 6 + 32 }, width: 270, height: 30, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end' }}>
          <Label value={t('speed', { v: Math.round(h.speed) })} fontSize={15} textAlign="middle-right" uiTransform={{ height: '100%', margin: { right: 6 } }} color={h.speed >= 100 ? GOLD : Color4.create(0.4, 1, 0.9, 0.9)} />
          <Icon name="boost" size={28} on={h.speed >= 100} tint={h.speed >= 100 ? GOLD : undefined} />
        </UiEntity>
      ) : null}
      {flying && h.range.text ? (
        // out of the middle (playtest): just above the radar on desktop, just under it on a phone
        <UiEntity uiTransform={{ positionType: 'absolute', position: h.phone ? { right: 16, top: 84 + 180 + 6 } : { right: 24, bottom: 24 + 270 + 6 }, width: 270, height: 30, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end' }}>
          <Label value={h.range.text} fontSize={15} textAlign="middle-right" uiTransform={{ height: '100%', margin: { right: 6 } }} color={h.range.inRange ? Color4.create(0.4, 1, 0.9, 0.9) : Color4.create(1, 0.6, 0.25, 0.95)} />
          <Icon name="target" size={28} on={h.range.inRange} tint={h.range.inRange ? undefined : Color4.create(1, 0.6, 0.25, 0.95)} />
        </UiEntity>
      ) : null}
      {flying && h.cursorFree && !h.phone && !h.warn && !h.held ? (
        // the cursor's free, so the mouse isn't steering: say why the ship isn't answering it (input.ts mouseLook)
        <UiEntity uiTransform={{ positionType: 'absolute', position: { top: BANNER_TOP + 34 * bannerLines + 4 }, width: '100%', flexDirection: 'column', alignItems: 'center' }}>
          <Label value={t('clickToSteer')} fontSize={20} color={Color4.create(0.6, 1, 0.95, 0.95)} />
          {/* the cursor's free, so this can be clicked: the way out (or hold Ctrl) */}
          <Button text={t('leaveButton')} width={300} size={16} onClick={() => leaveFighter(3)} />
          {canSwap() ? <SwapButton width={300} size={16} /> : null}
          <InvertButton width={300} size={16} />
          <Label value={t('leaveHint')} fontSize={13} color={Color4.create(0.7, 0.85, 0.9, 0.9)} />
        </UiEntity>
      ) : null}
      {h.warn || h.held ? (
        // up under the star's health bar with the banner, off the middle of the screen (playtest)
        <UiEntity uiTransform={{ positionType: 'absolute', position: { top: BANNER_TOP + 34 * bannerLines + 4 }, width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
          {h.warnTone === 'go' ? null : <Icon name="warning" size={30} on={now % 700 < 350} tint={h.held || h.warnTone === 'danger' ? Color4.create(1, 0.4, 0.9, 1) : Color4.create(1, 0.7, 0.3, 1)} />}
          <Label value={h.warn || (h.phone ? t('caughtJump') : t('caughtKeys'))} fontSize={h.warnTone === 'go' ? 24 : 22} color={h.held || h.warnTone === 'danger' ? Color4.create(1, 0.4, 0.9, 1) : h.warnTone === 'go' ? GOLD : Color4.create(1, 0.7, 0.3, 1)} />
        </UiEntity>
      ) : null}
      {now < h.bannerUntil ? (
        <UiEntity uiTransform={{ positionType: 'absolute', position: { top: BANNER_TOP }, width: '100%', height: 34 * bannerLines, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
          {h.bannerIcon ? <Icon name={h.bannerIcon} size={34} on tint={GOLD} /> : null}
          <Label value={h.banner} fontSize={24} color={GOLD} uiTransform={{ height: '100%', margin: { left: h.bannerIcon ? 8 : 0 } }} />
        </UiEntity>
      ) : null}
      {h.toasts.length ? <Toast /> : null}
      {h.glare > 0.01 && white < h.glare ? (
        <UiEntity uiTransform={{ width: '100%', height: '100%', positionType: 'absolute' }} uiBackground={{ color: Color4.create(1, 0.78, 0.4, h.glare) }} />
      ) : null}
      {white > 0.01 ? (
        <UiEntity uiTransform={{ width: '100%', height: '100%', positionType: 'absolute' }} uiBackground={{ color: Color4.create(1, 0.97, 0.88, white) }} />
      ) : null}
      {h.mode === 'hangar' && !h.seated ? <DeckBar /> : null}
      {h.mode === 'hangar' && !h.seated && h.langOpen ? <LanguagePanel /> : null}
      {h.mode === 'hangar' && !h.seated && h.controlsOpen ? <ControlsPanel /> : null}
      {(h.mode === 'pilot' || h.mode === 'copilot') && !h.phone ? <ControlsReminder /> : null}
      {h.mode === 'hangar' && !h.seated && h.settingsOpen ? <SettingsPanel /> : null}
      {h.mode === 'splash' ? <Splash /> : null}
      {(h.card || h.cardKey) && now < h.cardUntil ? (
        <UiEntity
          uiTransform={{ positionType: 'absolute', position: { top: h.mode === 'watch' ? '58%' : '26%', left: '25%' }, width: '50%', height: 22 * (cardLines(card, cardW, 20) + 2) + 24, padding: 12 }}
          uiBackground={{ color: Color4.create(0.02, 0.03, 0.06, 0.88) }}
        >
          <Label value={card} fontSize={20} color={Color4.create(0.9, 0.95, 1, 1)} textAlign="middle-center" uiTransform={{ width: '100%', height: '100%' }} />
        </UiEntity>
      ) : null}
    </UiEntity>
  )
}

/** The banner and warnings sit just under the star's health bar (top 24, about 34 tall). */
const BANNER_TOP = 64

export function setupHud() {
  ReactEcsRenderer.setUiRenderer(() => <Hud />)
}
