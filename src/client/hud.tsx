// The HUD: hull, boost and roll, the carrier's reserve, the star's health, warnings, a centred card, the radar, and
// the white of the star's light when it blinds you.
import { engine, UiCanvasInformation } from '@dcl/sdk/ecs'
import { Color4 } from '@dcl/sdk/math'
import ReactEcs, { Label, ReactEcsRenderer, UiEntity } from '@dcl/sdk/react-ecs'
import { hudState as h } from './hudState'
import { t } from './lang'
import { LANGS } from '../shared/i18n'
import { hasBriefing, splash, splashBack, splashBriefing, splashContinue, splashLang, splashPick, splashReplay } from './splash'
import { practice } from './practice'
import { keyboardFor } from '../shared/keyboard'

const CYAN = Color4.create(0.3, 1, 0.9, 1)
const DIM = Color4.create(0, 0, 0, 0.45)
const GOLD = Color4.create(1, 0.75, 0.3, 1)
const VIOLET = Color4.create(0.75, 0.35, 1, 1)

function Bar(props: { label: string; value: number; color: Color4; width: number }) {
  return (
    <UiEntity uiTransform={{ flexDirection: 'column', margin: { right: 16 } }}>
      <Label value={props.label} fontSize={13} color={props.color} uiTransform={{ height: 18 }} />
      <UiEntity uiTransform={{ width: props.width, height: 10 }} uiBackground={{ color: DIM }}>
        <UiEntity uiTransform={{ width: `${Math.max(0, Math.min(1, props.value)) * 100}%`, height: '100%' }} uiBackground={{ color: props.color }} />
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

/** The controls panel (Unknower's image), on the deck while you have no seat: 2:1, sized to the screen, up top so the
 *  pads stay in view below it. */
function ControlsPanel() {
  const canvas = UiCanvasInformation.getOrNull(engine.RootEntity)
  const cw = canvas?.width ?? 1600
  const w = Math.min(900, cw * 0.5)
  return (
    <UiEntity
      uiTransform={{ positionType: 'absolute', position: { top: 70, left: (cw - w) / 2 }, width: w, height: w / 2 }}
      uiBackground={{ texture: { src: 'assets/images/controls.png' }, textureMode: 'stretch' }}
    />
  )
}

/** The language picker on the deck: eight buttons along the bottom, yours lit (shared/i18n.ts). */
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
      <Label value={props.text} fontSize={props.size ?? 16} color={props.on ? Color4.create(0.02, 0.05, 0.08, 1) : Color4.create(0.85, 0.95, 1, 1)} />
    </UiEntity>
  )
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
        <Label value="HOLLOW STAR" fontSize={h.phone ? 40 : 64} color={GOLD_HI} uiTransform={{ height: h.phone ? 56 : 84 }} />
        <Label value={t('chooseLanguage')} fontSize={18} color={Color4.create(0.75, 0.9, 1, 1)} uiTransform={{ height: 40, margin: { bottom: 12 } }} />
        <UiEntity uiTransform={{ width: Math.min(cw - 32, 760), flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' }}>
          {LANGS.map((l) => (
            <Button key={l.code} text={l.name} width={h.phone ? 130 : 220} size={h.phone ? 16 : 20} on={h.lang === l.code} onClick={() => splashPick(l.code)} />
          ))}
        </UiEntity>
      </UiEntity>
    )
  if (st.stage === 'briefing') {
    const w = Math.min(cw * 0.7, 1100)
    return (
      <UiEntity uiTransform={{ ...full, flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
        {h.video ? <UiEntity uiTransform={{ width: w, height: Math.min((w * 9) / 16, ch * 0.7) }} uiBackground={{ videoTexture: { videoPlayerEntity: splash.video } }} /> : null}
        <UiEntity uiTransform={{ flexDirection: 'row' }}>
          <Button text={t('back')} width={180} size={18} onClick={splashBack} />
          <Button text={t('toCarrier')} width={h.phone ? 220 : 320} size={18} on onClick={splashContinue} />
        </UiEntity>
      </UiEntity>
    )
  }
  // practice: your keyboard along the bottom, lighting up as you press
  const kb = keyboardFor(h.lang)
  const kw = Math.min(cw * 0.42, 760) // small enough that your ship (just above it) stays in view
  const k = kw / 1774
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
          uiTransform={{ positionType: 'absolute', position: { left: (cw - kw) / 2, bottom: 8 }, width: kw, height: kw / 2 }}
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
          <Button key={l.code} text={l.label} width={l.label.length > 2 ? 60 : 40} size={12} on={h.lang === l.code} onClick={() => splashLang(l.code)} />
        ))}
      </UiEntity>
    </UiEntity>
  )
}

function LanguagePicker() {
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { left: 0, bottom: h.phone ? 110 : 24 }, width: '100%', flexDirection: 'row', justifyContent: 'center', alignItems: 'center' }}>
      <Label value={t('language')} fontSize={13} color={Color4.create(0.7, 0.85, 0.95, 1)} uiTransform={{ height: 28, margin: { right: 8 } }} />
      <UiEntity
        uiTransform={{ height: 28, width: 120, margin: { left: 3, right: 14 }, justifyContent: 'center', alignItems: 'center' }}
        uiBackground={{ color: Color4.create(0.45, 0.25, 0.05, 0.9) }}
        onMouseDown={splashReplay}
      >
        <Label value={t('practice')} fontSize={13} color={GOLD_HI} />
      </UiEntity>
      {LANGS.map((l) => (
        <UiEntity
          key={l.code}
          uiTransform={{ height: 28, width: l.label.length > 2 ? 64 : 40, margin: { left: 3, right: 3 }, justifyContent: 'center', alignItems: 'center' }}
          uiBackground={{ color: h.lang === l.code ? Color4.create(0.2, 0.9, 0.85, 0.9) : Color4.create(0.05, 0.1, 0.14, 0.8) }}
          onMouseDown={() => { h.lang = l.code }}
        >
          <Label value={l.label} fontSize={13} color={h.lang === l.code ? Color4.create(0.02, 0.05, 0.08, 1) : Color4.create(0.85, 0.95, 1, 1)} />
        </UiEntity>
      ))}
    </UiEntity>
  )
}

function Hud() {
  const now = Date.now()
  const flying = h.mode === 'pilot' || h.mode === 'copilot'
  const blind = now < h.blindUntil ? (h.blindUntil - now) / h.blindMs : 0
  const white = Math.min(1, blind)
  const card = h.cardKey ? t(h.cardKey) : h.card
  // the crosshair: gold on the open rift (fire!), violet on the star's crust, cyan with nothing in reach
  const reticle = now < h.hitFlashUntil || h.aim === 'rift' ? GOLD : h.aim === 'star' ? VIOLET : CYAN
  return (
    <UiEntity uiTransform={{ width: '100%', height: '100%', positionType: 'absolute' }}>
      {flying ? (
        // centred along the bottom on desktop, clear of the chat (left) and the radar (right) (playtest)
        <UiEntity uiTransform={h.phone ? { positionType: 'absolute', position: { left: '14%', top: 16 }, flexDirection: 'row', alignItems: 'flex-end' } : { positionType: 'absolute', position: { left: 0, bottom: 24 }, width: '100%', flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center' }}>
          <Bar label={t('hull', { n: Math.round(h.hull) })} value={h.hull / 100} color={h.hull < 30 ? Color4.create(1, 0.3, 0.3, 1) : CYAN} width={180} />
          {h.mode === 'pilot' ? <Bar label={t('boost')} value={h.boost} color={CYAN} width={100} /> : null}
          {h.mode === 'pilot' ? <Bar label={h.rollReady >= 1 ? t('dodgeReady') : t('dodge')} value={h.rollReady} color={CYAN} width={70} /> : null}
          <Label value={`${t('spares')} ${'◆ '.repeat(Math.max(0, h.reserve))}`} fontSize={14} color={GOLD} uiTransform={{ height: 28 }} />
        </UiEntity>
      ) : null}
      {flying && h.bossAwake ? (
        <UiEntity uiTransform={{ positionType: 'absolute', position: { top: 24, left: '30%' }, width: '40%', flexDirection: 'column', alignItems: 'center' }}>
          <Label value={t('theHollow')} fontSize={14} color={VIOLET} uiTransform={{ height: 20 }} />
          <UiEntity uiTransform={{ width: '100%', height: 12 }} uiBackground={{ color: DIM }}>
            <UiEntity uiTransform={{ width: `${Math.max(0, h.bossHp) * 100}%`, height: '100%' }} uiBackground={{ color: VIOLET }} />
          </UiEntity>
        </UiEntity>
      ) : null}
      {flying ? <Radar /> : null}
      {flying ? (
        // dead centre, where the explorer's own crosshair sits (it hides itself under a scene camera): shots go exactly
        // where the screen's centre points (aim.ts crosshairShot)
        <UiEntity uiTransform={{ positionType: 'absolute', position: { top: '50%', left: '50%' }, width: 22, height: 22, margin: { left: -11, top: -11 } }}>
          <UiEntity uiTransform={{ positionType: 'absolute', position: { left: 10, top: 0 }, width: 2, height: 22 }} uiBackground={{ color: reticle }} />
          <UiEntity uiTransform={{ positionType: 'absolute', position: { left: 0, top: 10 }, width: 22, height: 2 }} uiBackground={{ color: reticle }} />
        </UiEntity>
      ) : null}
      {flying && h.range.text ? (
        // out of the middle (playtest): just above the radar on desktop, just under it on a phone
        <UiEntity uiTransform={{ positionType: 'absolute', position: h.phone ? { right: 16, top: 84 + 180 + 6 } : { right: 24, bottom: 24 + 270 + 6 }, width: 270, height: 22, justifyContent: 'flex-end' }}>
          <Label value={h.range.text} fontSize={15} textAlign="middle-right" uiTransform={{ width: "100%", height: "100%" }} color={h.range.inRange ? Color4.create(0.4, 1, 0.9, 0.9) : Color4.create(1, 0.6, 0.25, 0.95)} />
        </UiEntity>
      ) : null}
      {h.warn || h.held ? (
        <UiEntity uiTransform={{ positionType: 'absolute', position: { top: '60%' }, width: '100%', justifyContent: 'center' }}>
          <Label value={h.warn || (h.phone ? t('caughtJump') : t('caughtKeys'))} fontSize={h.warnTone === 'go' ? 24 : 22} color={h.held || h.warnTone === 'danger' ? Color4.create(1, 0.4, 0.9, 1) : h.warnTone === 'go' ? GOLD : Color4.create(1, 0.7, 0.3, 1)} />
        </UiEntity>
      ) : null}
      {now < h.bannerUntil ? (
        <UiEntity uiTransform={{ positionType: 'absolute', position: { top: '20%' }, width: '100%', justifyContent: 'center' }}>
          <Label value={h.banner} fontSize={26} color={GOLD} />
        </UiEntity>
      ) : null}
      {h.glare > 0.01 && white < h.glare ? (
        <UiEntity uiTransform={{ width: '100%', height: '100%', positionType: 'absolute' }} uiBackground={{ color: Color4.create(1, 0.78, 0.4, h.glare) }} />
      ) : null}
      {white > 0.01 ? (
        <UiEntity uiTransform={{ width: '100%', height: '100%', positionType: 'absolute' }} uiBackground={{ color: Color4.create(1, 0.97, 0.88, white) }} />
      ) : null}
      {!h.phone && h.mode === 'hangar' && !h.seated ? <ControlsPanel /> : null}
      {h.mode === 'hangar' && !h.seated ? <LanguagePicker /> : null}
      {h.mode === 'splash' ? <Splash /> : null}
      {(h.card || h.cardKey) && now < h.cardUntil ? (
        <UiEntity
          uiTransform={{ positionType: 'absolute', position: { top: h.mode === 'watch' ? '58%' : '26%', left: '25%' }, width: '50%', height: 22 * (card.split('\n').length + 2) + 24, padding: 12 }}
          uiBackground={{ color: Color4.create(0.02, 0.03, 0.06, 0.88) }}
        >
          <Label value={card} fontSize={20} color={Color4.create(0.9, 0.95, 1, 1)} textAlign="middle-center" uiTransform={{ width: '100%', height: '100%' }} />
        </UiEntity>
      ) : null}
    </UiEntity>
  )
}

export function setupHud() {
  ReactEcsRenderer.setUiRenderer(() => <Hud />)
}
