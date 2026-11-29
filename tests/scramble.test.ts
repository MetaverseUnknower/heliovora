import { describe, expect, it } from 'vitest'
import { boardSpot, padSpot, onDeck, HANGAR_SPOTS } from '../src/shared/formation'
import { DARK_S, RUN_S, scramble } from '../src/shared/scramble'

describe('the scramble (playtest: "the last 10 seconds of the countdown more dramatic ... players can all be seen running from their pads to the ship")', () => {
  const ends = 100_000
  it('the lights go dark for the last 10 s and stay dark through the launch', () => {
    expect(scramble('countdown', ends, ends - 11_000).dark).toBe(false)
    expect(scramble('countdown', ends, ends - DARK_S * 1000 + 100).dark).toBe(true)
    expect(scramble('launching', ends, ends + 2000).dark).toBe(true)
    expect(scramble('fighting', ends, ends + 30_000).dark).toBe(false)
    expect(scramble('waiting', 0, ends).dark).toBe(false)
  })
  it('the crew run for their ships in the last moments', () => {
    expect(scramble('countdown', ends, ends - RUN_S * 1000 - 100).run).toBe(false)
    expect(scramble('countdown', ends, ends - RUN_S * 1000 + 100).run).toBe(true)
    expect(RUN_S).toBeGreaterThan(1.5)
    expect(RUN_S).toBeLessThan(DARK_S)
  })
  it("each runs to their own ship's side: off the pad, a run away, on the deck, beside its tail", () => {
    for (let f = 0; f < 5; f++)
      for (const seat of ['pilot', 'copilot'] as const) {
        const b = boardSpot(f, seat)
        const p = padSpot(f, seat)
        const d = Math.hypot(b.x - p.x, b.z - p.z)
        expect(d).toBeGreaterThan(4)
        expect(d).toBeLessThan(9)
        expect(onDeck(b)).toBe(true)
        expect(Math.abs(b.x - HANGAR_SPOTS[f].x)).toBeLessThan(2.5)
        expect(b.z).toBeLessThan(HANGAR_SPOTS[f].z)
      }
  })
})
