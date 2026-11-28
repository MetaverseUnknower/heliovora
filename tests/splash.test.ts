import { describe, expect, it } from 'vitest'
import { ARENA } from '../src/shared/arena'
import { HANGAR } from '../src/shared/formation'
import { ORBIT_S, splashOrbit, splashStep, SplashState } from '../src/shared/splash'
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

describe('splashStep (pick a language, watch the briefing, on to the carrier)', () => {
  const start: SplashState = { stage: 'language', lang: 'en' }
  it('picking a language sets it and moves on to the briefing', () => {
    expect(splashStep(start, { kind: 'pick', lang: 'ja' })).toEqual({ stage: 'briefing', lang: 'ja' })
  })
  it('continue (or skip) from the briefing ends it, keeping the language', () => {
    expect(splashStep({ stage: 'briefing', lang: 'ja' }, { kind: 'continue' })).toEqual({ stage: 'done', lang: 'ja' })
    expect(splashStep(start, { kind: 'continue' })).toEqual({ stage: 'done', lang: 'en' }) // skip straight past
  })
  it('the deck\'s Briefing button plays it again in your language', () => {
    expect(splashStep({ stage: 'done', lang: 'ko' }, { kind: 'replay' })).toEqual({ stage: 'briefing', lang: 'ko' })
  })
})
