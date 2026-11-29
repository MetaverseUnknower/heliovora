// The controls as a list, in the player's language (pure; playtest: "can you add a 'controls' tab that just shows the
// controls in the person's selected language, and add a small reminder of controls in the top right corner?"): what
// each key does, the keys labelled as that language's keyboard pictures label them (keyboardLayout.ts: AZERTY Z / Q in
// French, Espacio in Spanish, ...). The deck's CONTROLS panel and the corner reminder in flight both show it.
import { Key, Lang, tr } from './i18n'
import { KEYBOARD_CAPS } from './keyboardLayout'

export type ControlRow = { keys: string; action: string }
// Ctrl as each language's keyboards print it
const CTRL: Partial<Record<Lang, string>> = { de: 'Strg' }

export function controlsFor(lang: Lang, seat: 'pilot' | 'copilot'): ControlRow[] {
  const cap = (KEYBOARD_CAPS[lang] ?? KEYBOARD_CAPS.en) as Record<string, string>
  const t = (k: Key) => tr(lang, k)
  const pair = (a: string, b: string) => `${cap[a]} / ${cap[b]}`
  const both = (a: Key, b: Key) => `${t(a)} / ${t(b)}`
  const fire = { keys: `F / ${cap.click}`, action: t('actFire') }
  const leave = { keys: CTRL[lang] ?? 'Ctrl', action: t('ctlLeave') }
  if (seat === 'copilot') return [{ keys: cap.mouse, action: t('ctlAimTurret') }, fire, leave]
  return [
    { keys: cap.mouse, action: t('actAim') },
    { keys: pair('fwd', 'back'), action: both('actThrust', 'actReverse') },
    { keys: pair('rollL', 'rollR'), action: both('actRollL', 'actRollR') },
    { keys: pair('left', 'right'), action: both('actStrafeL', 'actStrafeR') },
    { keys: pair('up', 'down'), action: both('actUp', 'actDown') },
    { keys: cap.boost, action: t('actBoost') },
    fire,
    { keys: cap.dodge, action: t('actDodge') },
    { keys: cap.flip, action: t('actFlip') },
    { keys: pair('rollL', 'rollR'), action: t('ctlStruggle') },
    leave
  ]
}
