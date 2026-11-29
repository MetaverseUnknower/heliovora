import { describe, expect, it } from 'vitest'
import { ARENA } from '../src/shared/arena'
import { BAY, formationSlot, HANGAR, HANGAR_SPOTS, launchPath, LEAD, onDeck, padSpot, returnSpot, SPAWN } from '../src/shared/formation'
import { padAt, PAD_R } from '../src/shared/pads'
import { CRUISE, FIGHTERS, LAUNCH_S } from '../src/shared/tuning'
import { dist } from '../src/shared/vec'

describe('formation', () => {
  it('puts slot 0 at the lead and the others behind and to the sides, 8 m apart or more', () => {
    expect(formationSlot(0, LEAD, 0)).toEqual(LEAD)
    const s = [0, 1, 2, 3].map((i) => formationSlot(i, LEAD, 0))
    for (let i = 1; i < 4; i++) expect(s[i].z).toBeLessThan(LEAD.z)
    expect(s[1].x).toBeLessThan(LEAD.x)
    expect(s[2].x).toBeGreaterThan(LEAD.x)
    for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) expect(dist(s[i], s[j])).toBeGreaterThanOrEqual(8)
  })
})

describe('the launch path', () => {
  for (const id of [0, 1, 2, 3, 4])
    it(`fighter ${id}: from its hangar spot to its slot, smoothly, inside the scene`, () => {
      const a = launchPath(id, 0)
      expect(dist(a, HANGAR_SPOTS[id])).toBeLessThan(0.01)
      const b = launchPath(id, LAUNCH_S)
      expect(dist(b, formationSlot(id, LEAD, 0))).toBeLessThan(0.01)
      expect(b.yaw).toBeCloseTo(0, 0)
      let prev = a
      for (let t = 0.1; t <= LAUNCH_S + 1e-9; t += 0.1) {
        const p = launchPath(id, t)
        expect(dist(p, prev)).toBeLessThanOrEqual(CRUISE * 0.1) // no faster than cruise
        expect(p.x).toBeGreaterThan(0)
        expect(p.x).toBeLessThan(ARENA.sceneMax)
        expect(p.z).toBeGreaterThan(0)
        expect(p.z).toBeLessThan(ARENA.sceneMax)
        expect(p.y).toBeGreaterThan(0)
        expect(p.y).toBeLessThan(ARENA.ceilY)
        prev = p
      }
    })
  it('passes out through the bay', () => {
    const mid = [0, 1, 2, 3, 4].map((id) => launchPath(id, LAUNCH_S * 0.35))
    for (const p of mid) expect(p.z).toBeGreaterThan(BAY.z - 5)
  })
  it('every fighter\'s X-wings fit through the bay as it passes it', () => {
    for (const id of [0, 1, 2, 3, 4])
      for (let t = 0; t <= LAUNCH_S * 0.5; t += 0.02) { // going out through the opening (the back slots end up high above its line)
        const p = launchPath(id, t)
        if (Math.abs(p.z - BAY.z) > 1) continue
        expect(p.x - 8.94 / 2).toBeGreaterThan(BAY.x0)
        expect(p.x + 8.94 / 2).toBeLessThan(BAY.x1)
        expect(p.y + 1.1).toBeLessThan(BAY.top)
      }
  })
})

describe('onDeck', () => {
  it('is true anywhere inside the hangar, false outside it (where the stock sky shows)', () => {
    expect(onDeck(SPAWN)).toBe(true)
    expect(onDeck({ x: HANGAR.x0 + 1, y: 0.1, z: HANGAR.z1 - 1 })).toBe(true)
    expect(onDeck({ x: 6, y: 0.5, z: 6 })).toBe(false) // the avatar park, left behind by a scene reload
    expect(onDeck({ x: 256, y: 0.1, z: 120 })).toBe(false) // walked out through the bay
    expect(onDeck({ x: 256, y: 30, z: 20 })).toBe(false) // on the carrier's roof
  })
})

describe('five fighters (up to ten players)', () => {
  const SPAN = 8.94 / 2 // fighter.py: wingtip to wingtip
  it('the carrier holds five, wingtips clear of each other and of the bay\'s edges', () => {
    expect(FIGHTERS).toBe(5)
    expect(HANGAR_SPOTS).toHaveLength(5)
    for (let i = 1; i < 5; i++) expect(HANGAR_SPOTS[i].x - HANGAR_SPOTS[i - 1].x).toBeGreaterThan(2 * SPAN + 2)
    expect(HANGAR_SPOTS[0].x - SPAN).toBeGreaterThan(BAY.x0)
    expect(HANGAR_SPOTS[4].x + SPAN).toBeLessThan(BAY.x1)
  })
  it('the pads between two fighters are well apart', () => {
    for (let i = 1; i < 5; i++) expect((HANGAR_SPOTS[i].x - 3.2) - (HANGAR_SPOTS[i - 1].x + 3.2)).toBeGreaterThan(4)
  })
  it('flies a five-ship V, every slot at least 10 m from every other', () => {
    const s = [0, 1, 2, 3, 4].map((i) => formationSlot(i, LEAD, 0))
    for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) expect(dist(s[i], s[j])).toBeGreaterThanOrEqual(10)
  })
})

describe('back from a mission you stand in front of your own pad (playtest: "can they be standing in front of their pilot pads instead of all in the same spot")', () => {
  it('each seat has its own spot, on the deck, just off its pad (not on it: that would board you again)', () => {
    const spots = new Set<string>()
    for (let f = 0; f < 5; f++)
      for (const seat of ['pilot', 'copilot'] as const) {
        const r = returnSpot(f, seat)
        const p = padSpot(f, seat)
        spots.add(`${r.x},${r.z}`)
        expect(onDeck(r)).toBe(true)
        const d = Math.hypot(r.x - p.x, r.z - p.z)
        expect(d).toBeGreaterThan(PAD_R + 0.5)
        expect(d).toBeLessThan(4)
        expect(padAt(r, [{ fighter: f, seat, x: p.x, z: p.z }])).toBe(-1)
      }
    expect(spots.size).toBe(10)
  })
})
