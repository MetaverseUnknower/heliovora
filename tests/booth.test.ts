import { describe, expect, it } from 'vitest'
import { BOOTHS, boothAt, boothStep, BOOTH_DWELL_S, newBooth } from '../src/shared/booth'
import { HANGAR, HANGAR_SPOTS, SPAWN } from '../src/shared/formation'

const run = (steps: [number, number][]) => {
  let s = newBooth()
  const out: number[] = []
  for (const [t, at] of steps) {
    const r = boothStep(s, at, t)
    s = r.state
    if (r.enter) out.push(t)
  }
  return out
}

describe('flight training booths (playtest: "start the player in the carrier, and add little Flight Training booths")', () => {
  it('stand inside the hangar, clear of the spawn and the pads', () => {
    for (const b of BOOTHS) {
      expect(b.x).toBeGreaterThan(HANGAR.x0 + 1)
      expect(b.x).toBeLessThan(HANGAR.x1 - 1)
      expect(b.z).toBeGreaterThan(HANGAR.z0)
      expect(Math.hypot(b.x - SPAWN.x, b.z - SPAWN.z)).toBeGreaterThan(8)
      for (const s of HANGAR_SPOTS) expect(Math.hypot(b.x - s.x, b.z - s.z)).toBeGreaterThan(10)
    }
  })
  it('finds the booth you are standing in', () => {
    expect(boothAt({ x: BOOTHS[0].x, y: 0.1, z: BOOTHS[0].z })).toBe(0)
    expect(boothAt({ x: BOOTHS[1].x + 0.5, y: 0.1, z: BOOTHS[1].z })).toBe(1)
    expect(boothAt({ x: SPAWN.x, y: 0.1, z: SPAWN.z })).toBe(-1)
  })
  it('stand in one a moment and you are in training; walking through does nothing', () => {
    expect(run([[0, -1], [1, 0], [1 + BOOTH_DWELL_S + 0.05, 0]])).toEqual([1 + BOOTH_DWELL_S + 0.05])
    expect(run([[0, -1], [1, 0], [1.2, -1], [2, -1]])).toEqual([])
  })
  it('back from training, standing where you came out does not send you straight back: step out first', () => {
    // you come back still in the booth: nothing until you have left it and come in again
    let s = newBooth(false)
    const r1 = boothStep(s, 0, 0)
    s = boothStep(r1.state, 0, 5).state
    expect(boothStep(s, 0, 6).enter).toBe(false)
    s = boothStep(s, -1, 7).state
    s = boothStep(s, 0, 8).state
    expect(boothStep(s, 0, 8 + BOOTH_DWELL_S + 0.05).enter).toBe(true)
  })
})
