import { describe, expect, it } from 'vitest'
import { createSmoother, Pose } from '../src/shared/smooth'

const p = (t: number, o: Partial<Pose> = {}): Pose => ({ x: 0, y: 50, z: 0, yaw: 0, pitch: 0, bank: 0, seq: t, t, ...o })

describe('pose smoother', () => {
  it('interpolates 120 ms behind', () => {
    const s = createSmoother(120)
    s.push(p(0, { x: 0 }), 1000)
    s.push(p(100, { x: 10 }), 1100)
    expect(s.at(1170)!.x).toBeCloseTo(5)
  })
  it('turns yaw the short way round', () => {
    const s = createSmoother(120)
    s.push(p(0, { yaw: 350 }), 1000)
    s.push(p(100, { yaw: 10 }), 1100)
    const y = s.at(1170)!.yaw
    expect(Math.min(y, 360 - y)).toBeLessThan(1)
  })
  it('ignores an older seq', () => {
    const s = createSmoother(120)
    s.push(p(100, { x: 10 }), 1100)
    s.push(p(50, { x: 999 }), 1120)
    expect(s.at(1400)!.x).toBeCloseTo(10)
  })
  it('snaps on a relaunch (seq +1000) or a jump of over 40 m — Review Focus 2', () => {
    const s = createSmoother(120)
    s.push(p(0, { x: 0 }), 1000)
    s.push(p(100, { x: 10 }), 1100)
    s.push(p(200, { x: 12, seq: 1200 }), 1200)
    expect(s.at(1210)!.x).toBeCloseTo(12)
    const j = createSmoother(120)
    j.push(p(0, { x: 0 }), 1000)
    j.push(p(100, { x: 80 }), 1100)
    expect(j.at(1101)!.x).toBeCloseTo(80)
  })
  it('extrapolates at most 300 ms, then holds', () => {
    const s = createSmoother(120)
    s.push(p(0, { x: 0 }), 1000)
    s.push(p(100, { x: 10 }), 1100)
    // 500 ms after the last pose: render time is 380 ms past it, capped at 300 → x = 10 + 30
    expect(s.at(1600)!.x).toBeCloseTo(40)
    expect(s.at(3000)!.x).toBeCloseTo(40)
  })
  it('has nothing before the first pose', () => {
    expect(createSmoother().at(0)).toBeNull()
  })
})

describe('the smoother stays inside the scene', () => {
  it('never extrapolates a fighter past the scene edge', () => {
    const s = createSmoother(120, { min: 0, max: 512, top: 200 })
    s.push(p(0, { x: 500 }), 1000)
    s.push(p(100, { x: 510 }), 1100)
    expect(s.at(1500)!.x).toBeLessThanOrEqual(511)
  })
})

describe('bank wraps (six degrees of freedom: a ship can roll all the way round)', () => {
  it('goes the short way from 170° to -170°, through 180°', () => {
    const s = createSmoother(100)
    s.push(p(0, { bank: 170 }), 0)
    s.push(p(100, { bank: -170 }), 100)
    const mid = s.at(150)!
    expect(Math.abs(Math.abs(mid.bank) - 180)).toBeLessThan(1)
  })
})
