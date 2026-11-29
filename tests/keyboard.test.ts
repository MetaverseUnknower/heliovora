import { describe, expect, it } from 'vitest'
import { existsSync } from 'fs'
import { LANGS } from '../src/shared/i18n'
import { ACTIONS, keyboardFor, litActions } from '../src/shared/keyboard'
import { KEYBOARD_SIZE } from '../src/shared/keyboardLayout'

const idle = { thrust: 0, strafe: 0, lift: 0, roll: 0, boost: false, fKey: false, click: false, mouse: false, dodge: false, flip: false }

describe('the practice keyboard (playtest: "your own svg version of the keyboard control guide ... for every language")', () => {
  it('every language has its own picture', () => {
    for (const l of LANGS) {
      expect(keyboardFor(l.code).image).toBe(`assets/images/keyboard/${l.code}.png`)
      expect(existsSync(keyboardFor(l.code).image)).toBe(true)
    }
  })
  it('matches the controls: A / D roll, 2 / 3 strafe, 1 the U-turn, 4 dodge (playtest: "strafe is 2 and 3 and uturn is 1"); French has AZERTY caps', () => {
    const en = keyboardFor('en').label
    expect([en.rollL, en.rollR, en.left, en.right, en.flip, en.dodge, en.fwd]).toEqual(['A', 'D', '2', '3', '1', '4', 'W'])
    const fr = keyboardFor('fr').label
    expect([fr.fwd, fr.rollL]).toEqual(['Z', 'Q'])
    // the roll keys share a row, A left of D; the strafe keys share the number row
    const b = keyboardFor('en').box
    expect(b.rollL[1]).toBe(b.rollR[1])
    expect(b.rollL[0]).toBeLessThan(b.rollR[0])
    expect(b.left[1]).toBe(b.right[1])
    expect(b.left[1]).toBeLessThan(b.fwd[1])
  })
  it('every action has a box inside the picture', () => {
    for (const l of LANGS)
      for (const a of ACTIONS) {
        const [x0, y0, x1, y1] = keyboardFor(l.code).box[a]
        expect(x1).toBeGreaterThan(x0)
        expect(y1).toBeGreaterThan(y0)
        expect(x0).toBeGreaterThanOrEqual(0)
        expect(x1).toBeLessThanOrEqual(KEYBOARD_SIZE.w)
        expect(y1).toBeLessThanOrEqual(KEYBOARD_SIZE.h)
      }
  })
  it('lights what you\'re pressing, and only that', () => {
    expect(litActions(idle)).toEqual([])
    expect(litActions({ ...idle, thrust: 1, strafe: -1 }).sort()).toEqual(['fwd', 'left'])
    expect(litActions({ ...idle, thrust: -1, lift: -1, roll: 1 }).sort()).toEqual(['back', 'down', 'rollR'])
    expect(litActions({ ...idle, boost: true, fKey: true, dodge: true, flip: true }).sort()).toEqual(['boost', 'dodge', 'fire', 'flip'])
    expect(litActions({ ...idle, mouse: true, click: true }).sort()).toEqual(['click', 'mouse'])
  })
})
