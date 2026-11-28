// The practice keyboard (pure): which key glows for what you're doing, on Unknower's keyboard images (playtest: "with
// the keys lighting up as you press them"). French players get the AZERTY image (Z Q S D: the explorer reads keys by
// position, so the key French players call Z is the one at W); everyone else the English one for now. Boxes are in
// the images' own pixels (1774 × 887), measured off the images; a new image needs its boxes measured again.
import { Lang } from './i18n'

export const ACTIONS = ['fwd', 'back', 'left', 'right', 'up', 'down', 'rollL', 'rollR', 'boost', 'fire', 'dodge', 'flip', 'mouse', 'click'] as const
export type Action = (typeof ACTIONS)[number]
type Box = [number, number, number, number]
export type Keyboard = { image: string; box: Record<Action, Box>; label: Record<Action, string> }

const MOUSE: Box = [1300, 375, 1407, 521]
const CLICK: Box = [1300, 375, 1352, 445]

const EN: Keyboard = {
  image: 'assets/images/controls.png',
  box: {
    // A / D roll, 1 / 3 strafe, 2 the cobra turn, 4 the dodge (playtest remap)
    fwd: [324, 480, 393, 530], back: [349, 542, 418, 593], left: [208, 416, 275, 468], right: [366, 416, 432, 468],
    up: [460, 668, 890, 725], down: [100, 607, 291, 657], rollL: [265, 542, 335, 593], rollR: [430, 542, 498, 593],
    boost: [409, 480, 477, 530], fire: [511, 542, 579, 593], dodge: [444, 416, 510, 468], flip: [286, 416, 353, 468],
    mouse: MOUSE, click: CLICK
  },
  label: {
    fwd: 'W', back: 'S', left: '1', right: '3', up: 'Space', down: 'Shift', rollL: 'A', rollR: 'D', boost: 'E', fire: 'F',
    dodge: '4', flip: '2', mouse: 'Mouse', click: 'Click'
  }
}
const FR: Keyboard = {
  image: 'assets/images/french-controls.png',
  box: {
    fwd: [325, 473, 393, 525], back: [343, 536, 413, 590], left: [200, 410, 272, 465], right: [366, 410, 437, 465],
    up: [450, 668, 890, 730], down: [100, 601, 284, 653], rollL: [261, 536, 332, 590], rollR: [424, 536, 495, 590],
    boost: [406, 473, 475, 525], fire: [505, 536, 576, 590], dodge: [449, 410, 518, 465], flip: [284, 410, 357, 465],
    mouse: MOUSE, click: CLICK
  },
  label: { ...EN.label, fwd: 'Z', rollL: 'Q', up: 'Espace', down: 'Maj', mouse: 'Souris', click: 'Clic' }
}

export const keyboardFor = (lang: Lang): Keyboard => (lang === 'fr' ? FR : EN)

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
