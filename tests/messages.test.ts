import { describe, expect, it } from 'vitest'
import { RunEvent } from '../src/shared/run'
import { decodeEvent, encodeEvent } from '../src/shared/wire'

const v = { x: 1, y: 2, z: 3 }
const all: RunEvent[] = [
  { kind: 'telegraph', attack: 'tendril', targetId: 1, aim: v, ms: 1400 },
  { kind: 'grab', fighterId: 2 },
  { kind: 'release', fighterId: 2, how: 'shot' },
  { kind: 'inhale', ms: 3500 },
  { kind: 'flare', origin: v, dir: v, speed: 40, at: 99, spread: 12 },
  { kind: 'open', ms: 3000 },
  { kind: 'close' },
  { kind: 'roar', phase: 2 },
  { kind: 'dead' },
  { kind: 'launch', fighters: [0, 2] },
  { kind: 'down', fighterId: 1 },
  { kind: 'relaunch', fighterId: 1 },
  { kind: 'won' },
  { kind: 'lost' },
  { kind: 'reset' },
  { kind: 'wake' },
  { kind: 'blind', fighterId: 1, ms: 1600 }
]

describe('the event wire', () => {
  for (const e of all) it(`round-trips ${e.kind}`, () => expect(decodeEvent(encodeEvent(e))).toEqual(e))
  it('drops unknown or broken events', () => {
    expect(decodeEvent('{"kind":"nope"}')).toBeNull()
    expect(decodeEvent('not json')).toBeNull()
  })
})
