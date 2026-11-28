import { describe, expect, it } from 'vitest'
import { ACTIONS, keyboardFor, litActions } from '../src/shared/keyboard'

const idle = { thrust: 0, strafe: 0, lift: 0, roll: 0, boost: false, fKey: false, click: false, mouse: false, dodge: false, flip: false }

describe('the practice keyboard (keys light up as you press them)', () => {
  it('French gets the AZERTY image; everyone else the English one', () => {
    expect(keyboardFor('fr').image).toBe('assets/images/french-controls.png')
    expect(keyboardFor('fr').label.fwd).toBe('Z')
    expect(keyboardFor('fr').label.rollL).toBe('Q')
    expect(keyboardFor('en').image).toBe('assets/images/controls.png')
    expect(keyboardFor('ja').label.fwd).toBe('W')
  })
  it('matches the controls (playtest: "A and D are roll, 1 and 3 are strafe, and 2 is a cobra turn")', () => {
    const en = keyboardFor('en').label
    expect([en.rollL, en.rollR, en.left, en.right, en.flip, en.dodge]).toEqual(['A', 'D', '1', '3', '2', '4'])
    // the A key's box lights for rolling left now, the 1 key's for strafing left
    expect(keyboardFor('en').box.rollL).toEqual([265, 542, 335, 593])
    expect(keyboardFor('en').box.left).toEqual([208, 416, 275, 468])
  })
  it('every action has a box on both keyboards, inside the 1774 × 887 image', () => {
    for (const lang of ['en', 'fr'] as const)
      for (const a of ACTIONS) {
        const [x0, y0, x1, y1] = keyboardFor(lang).box[a]
        expect(x1).toBeGreaterThan(x0)
        expect(y1).toBeGreaterThan(y0)
        expect(x0).toBeGreaterThanOrEqual(0)
        expect(x1).toBeLessThanOrEqual(1774)
        expect(y1).toBeLessThanOrEqual(887)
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
