import { describe, expect, it } from 'vitest'
import { newPadWalk, padAt, padStep, PAD_DWELL_S, PAD_LEAVE_S, PAD_R } from '../src/shared/pads'

const pads = [{ fighter: 0, seat: 'pilot' as const, x: 10, z: 10 }, { fighter: 0, seat: 'copilot' as const, x: 16, z: 10 }]

describe('padAt', () => {
  it('finds the pad you\'re standing on (or jumping over), and none between them or high above', () => {
    expect(padAt({ x: 10.5, y: 0.2, z: 9.6 }, pads)).toBe(0)
    expect(padAt({ x: 16, y: 0.2, z: 10 }, pads)).toBe(1)
    expect(padAt({ x: 13, y: 0.2, z: 10 }, pads)).toBe(-1)
    expect(padAt({ x: 10 + PAD_R + 0.1, y: 0.2, z: 10 }, pads)).toBe(-1)
    expect(padAt({ x: 10, y: 3, z: 10 }, pads)).toBe(0) // mid-jump over it (playtest: a jump lost you your seat)
    expect(padAt({ x: 10, y: 6, z: 10 }, pads)).toBe(-1)
  })
})

describe('padStep (walk on to claim a seat, step off to give it up)', () => {
  const run = (steps: [number, number][], seat: { fighter: number; seat: 'pilot' | 'copilot' } | null, phase = 'waiting') => {
    let s = newPadWalk()
    const out: string[] = []
    for (const [t, pad] of steps) {
      const r = padStep(s, pad, t, pads, seat, phase)
      s = r.state
      if (r.intent) out.push(r.intent.kind === 'board' ? `board ${r.intent.fighter} ${r.intent.seat}` : 'leave')
    }
    return out
  }
  it('boards once you\'ve stood on a pad for PAD_DWELL_S, once', () => {
    expect(run([[0, 0], [PAD_DWELL_S - 0.05, 0]], null)).toEqual([])
    expect(run([[0, 0], [PAD_DWELL_S + 0.01, 0], [1, 0], [2, 0]], null)).toEqual(['board 0 pilot'])
  })
  it('walking straight across a pad doesn\'t claim it', () => {
    expect(run([[0, 0], [0.1, -1], [0.5, -1]], null)).toEqual([])
  })
  it('stepping off your own pad before launch gives the seat up, once you\'ve stayed off a moment', () => {
    expect(run([[0, 0], [0.5, -1], [0.5 + PAD_LEAVE_S + 0.01, -1]], { fighter: 0, seat: 'pilot' })).toEqual(['leave'])
    expect(run([[0, 0], [0.5, -1], [0.5 + PAD_LEAVE_S + 0.01, -1]], { fighter: 0, seat: 'pilot' }, 'countdown')).toEqual(['leave'])
  })
  it('a stumble off and back on keeps the seat (playtest: "if you jump on your pad you get excluded")', () => {
    expect(run([[0, 0], [0.5, -1], [0.5 + PAD_LEAVE_S * 0.8, -1], [0.5 + PAD_LEAVE_S * 0.9, 0], [5, 0]], { fighter: 0, seat: 'pilot' }, 'countdown')).toEqual([])
  })
  it('keeps the seat once the fight is on (you\'re launched, not walking)', () => {
    expect(run([[0, 0], [0.5, -1]], { fighter: 0, seat: 'pilot' }, 'fighting')).toEqual([])
  })
  it('standing on the seat you already hold does nothing', () => {
    expect(run([[0, 0], [1, 0]], { fighter: 0, seat: 'pilot' })).toEqual([])
  })
})
