// The practice keyboard (pure): which key glows for what you're doing (playtest: "with the keys lighting up as you
// press them"), on pictures drawn by tools/keyboard.py, one per language (playtest: "your own svg version of the
// keyboard control guide ... for every language"). Boxes are in the pictures' own pixels (keyboardLayout.ts).
import { Lang } from './i18n'
import { KEYBOARD_BOX, KEYBOARD_CAPS } from './keyboardLayout'

export const ACTIONS = ['fwd', 'back', 'left', 'right', 'up', 'down', 'rollL', 'rollR', 'boost', 'fire', 'dodge', 'flip', 'mouse', 'click'] as const
export type Action = (typeof ACTIONS)[number]
type Box = [number, number, number, number]
export type Keyboard = { image: string; box: Record<Action, Box>; label: Record<Action, string> }

// the pictures and where each key sits in them are drawn by tools/keyboard.py (keyboardLayout.ts), one per language,
// in its own words; French has AZERTY caps (the explorer reads keys by position, so the boxes are the same)
export const keyboardFor = (lang: Lang): Keyboard => ({
  image: `assets/images/keyboard/${lang}.png`,
  box: KEYBOARD_BOX as Record<Action, Box>,
  label: (KEYBOARD_CAPS[lang] ?? KEYBOARD_CAPS.en) as Record<Action, string>
})

/** What's being pressed right now, as keyboard actions. fKey / click are F and the mouse button (both fire); mouse
 *  is the mouse moving; dodge / flip are held a moment by the caller so a tap is seen. */
export function litActions(i: {
  thrust: number; strafe: number; lift: number; roll: number; boost: boolean; fKey: boolean; click: boolean; mouse: boolean; dodge: boolean; flip: boolean
}): Action[] {
  const on: Action[] = []
  if (i.thrust > 0) on.push('fwd')
  if (i.thrust < 0) on.push('back')
  if (i.strafe < 0) on.push('left')
  if (i.strafe > 0) on.push('right')
  if (i.lift > 0) on.push('up')
  if (i.lift < 0) on.push('down')
  if (i.roll < 0) on.push('rollL')
  if (i.roll > 0) on.push('rollR')
  if (i.boost) on.push('boost')
  if (i.fKey) on.push('fire')
  if (i.dodge) on.push('dodge')
  if (i.flip) on.push('flip')
  if (i.mouse) on.push('mouse')
  if (i.click) on.push('click')
  return on
}
