import { describe, expect, it } from 'vitest'
import { ARENA } from '../src/shared/arena'
import { BAY, HANGAR } from '../src/shared/formation'
import { ORBIT_S, RING, splashOrbit, splashStep, SplashState, throughRing, wrapPractice } from '../src/shared/splash'
import { dist, dot, norm, sub } from '../src/shared/vec'

const C = ARENA.center
const carrier = { x: (HANGAR.x0 + HANGAR.x1) / 2, y: 8, z: (HANGAR.z0 + HANGAR.z1) / 2 }
const offAxisDeg = (from: { x: number; y: number; z: number }, look: { x: number; y: number; z: number }, p: { x: number; y: number; z: number }) =>
  (Math.acos(Math.max(-1, Math.min(1, dot(norm(sub(look, from)), norm(sub(p, from)))))) * 180) / Math.PI

describe('splashOrbit (the camera out in space behind the language picker)', () => {
  it('stays in the scene, under the height limit, clear of the star\'s corona', () => {
    for (let t = 0; t <= ORBIT_S; t += 0.5) {
      const { pos } = splashOrbit(t)
      expect(pos.x).toBeGreaterThan(5)
      expect(pos.z).toBeGreaterThan(5)
      expect(pos.x).toBeLessThan(ARENA.sceneMax - 5)
      expect(pos.z).toBeLessThan(ARENA.sceneMax - 5)
      expect(pos.y).toBeLessThan(ARENA.ceilY)
      expect(dist(pos, C)).toBeGreaterThan(ARENA.coronaR * 3)
    }
  })
  it('always has the star in view, and the carrier comes into the frame on each loop', () => {
    let carrierSeen = 0
    for (let t = 0; t < ORBIT_S; t += 0.5) {
      const { pos, look } = splashOrbit(t)
      expect(offAxisDeg(pos, look, C)).toBeLessThan(25)
      if (offAxisDeg(pos, look, carrier) < 28) carrierSeen++
    }
    expect(carrierSeen).toBeGreaterThan(0)
  })
  it('moves smoothly and loops', () => {
    for (let t = 0; t < ORBIT_S; t += 0.1) expect(dist(splashOrbit(t).pos, splashOrbit(t + 0.1).pos)).toBeLessThan(4)
    expect(dist(splashOrbit(0).pos, splashOrbit(ORBIT_S).pos)).toBeLessThan(0.01)
  })
})

describe('splashStep (pick a language, practise, the briefing when you like, on to the carrier)', () => {
  const start: SplashState = { stage: 'language', lang: 'en' }
  it('picking a language sets it and puts you straight into practice', () => {
    expect(splashStep(start, { kind: 'pick', lang: 'fr' })).toEqual({ stage: 'practice', lang: 'fr' })
  })
  it('the briefing opens from practice and goes back to it', () => {
    const b = splashStep({ stage: 'practice', lang: 'ja' }, { kind: 'briefing' })
    expect(b).toEqual({ stage: 'briefing', lang: 'ja' })
    expect(splashStep(b, { kind: 'back' })).toEqual({ stage: 'practice', lang: 'ja' })
  })
  it('continue ends it from anywhere, keeping the language', () => {
    expect(splashStep({ stage: 'practice', lang: 'ja' }, { kind: 'continue' })).toEqual({ stage: 'done', lang: 'ja' })
    expect(splashStep({ stage: 'briefing', lang: 'ja' }, { kind: 'continue' })).toEqual({ stage: 'done', lang: 'ja' })
    expect(splashStep(start, { kind: 'continue' })).toEqual({ stage: 'done', lang: 'en' })
  })
  it('the deck\'s button goes back to practice in your language', () => {
    expect(splashStep({ stage: 'done', lang: 'ko' }, { kind: 'replay' })).toEqual({ stage: 'practice', lang: 'ko' })
  })
})

describe('wrapPractice (endless space: fly off one edge, come back in at the other)', () => {
  it('leaves you alone well inside', () => {
    const p = { x: C.x + 100, y: C.y, z: C.z - 50 }
    expect(wrapPractice(p)).toEqual(p)
  })
  it('near the arena\'s edge, brings you in on the opposite side, keeping your height', () => {
    const p = { x: C.x + ARENA.radius - 20, y: C.y + 30, z: C.z }
    const w = wrapPractice(p)
    expect(w.x).toBeLessThan(C.x - ARENA.radius + 60)
    expect(w.y).toBeCloseTo(C.y + 30)
    expect(dist(w, C)).toBeLessThan(ARENA.radius - 30)
  })
  it('never wraps up and down: flying low or high, you stay where you are (the floor and ceiling hold you)', () => {
    const low = { x: C.x, y: ARENA.floorY + 5, z: C.z + 200 }
    const high = { x: C.x, y: ARENA.ceilY - 5, z: C.z + 200 }
    expect(wrapPractice(low)).toEqual(low)
    expect(wrapPractice(high)).toEqual(high)
  })
})

describe('the carrier ring (fly through it to finish practice)', () => {
  it('hangs in front of the bay, inside the practice space', () => {
    expect(RING.c.z).toBeGreaterThan(BAY.z + 10)
    expect(RING.c.x).toBeCloseTo((BAY.x0 + BAY.x1) / 2)
    expect(dist(RING.c, ARENA.center)).toBeLessThan(ARENA.radius - 30) // the wrap never jumps you past it
  })
  it('counts a pass through it, either way, and not a pass beside it', () => {
    const a = { x: RING.c.x + 2, y: RING.c.y - 1, z: RING.c.z + 3 }
    const b = { x: RING.c.x + 2, y: RING.c.y - 1, z: RING.c.z - 3 }
    expect(throughRing(a, b)).toBe(true)
    expect(throughRing(b, a)).toBe(true)
    const side = (p: { x: number; y: number; z: number }) => ({ ...p, x: p.x + RING.r + 2 })
    expect(throughRing(side(a), side(b))).toBe(false)
    expect(throughRing(a, { ...a, z: a.z - 1 })).toBe(false) // not yet at it
  })
})

describe('the way to the ring is never wrapped (playtest: "it keeps moving me before i can actually get to the carrier")', () => {
  it('approaching the carrier from any angle, near the arena\'s edge, you stay put', () => {
    for (const dx of [-200, -120, 0, 120, 200])
      for (const dz of [-30, 10, 60, 120])
        for (const dy of [-14, 0, 10]) {
          // low (under the ring, down by the bay), level, or above; between the ring and the carrier too
          const p = { x: RING.c.x + dx, y: RING.c.y + dy, z: RING.c.z + dz }
          expect(wrapPractice(p)).toEqual(p)
        }
  })
  it('still wraps at the arena\'s edge far from the carrier', () => {
    const p = { x: C.x + ARENA.radius - 20, y: C.y, z: C.z + 100 }
    expect(wrapPractice(p)).not.toEqual(p)
  })
})
