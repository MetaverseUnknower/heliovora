import { describe, expect, it } from 'vitest'
import { ARENA } from '../src/shared/arena'
import { Boss, BossEvent, hitBoss, newBoss, shaftDir, stepBoss, Target } from '../src/shared/boss'
import { BLIND_COOLDOWN_MS, BLIND_WINDUP_MS, PHASE_AT, WAKE_MS } from '../src/shared/tuning'
import { add, scale } from '../src/shared/vec'

const C = ARENA.center
const zero = { x: 0, y: 0, z: 0 }
const T = (id: number, pos = { x: C.x + 60, y: C.y, z: C.z }): Target => ({ id, pos, vel: zero, rolling: true, alive: true })
const kinds = (es: { kind: string }[]) => es.map((e) => e.kind)
function run(b: Boss, from: number, to: number, targets: (now: number) => Target[]) {
  const events: (BossEvent & { now: number })[] = []
  for (let now = from; now <= to; now += 100) {
    const r = stepBoss(b, now, targets(now), () => 0)
    b = r.boss
    for (const e of r.events) events.push({ ...e, now })
  }
  return { boss: b, events }
}
/** knock it down to a phase with core hits */
function toPhase(b: Boss, p: number, now = 0) {
  b = { ...b, dormant: false }
  const at = p === 2 ? PHASE_AT[0] : PHASE_AT[1]
  while (b.hp / b.maxHp >= at) b = hitBoss({ ...b, open: true }, 'core', now).boss
  return { ...b, open: false, windups: [], nextAt: 1e12 }
}

describe('the dormant star', () => {
  it('never attacks while it sleeps', () => {
    const b = newBoss(1)
    expect(b.dormant).toBe(true)
    expect(kinds(run(b, 0, 30000, () => [T(0)]).events)).not.toContain('telegraph')
  })
  it('wakes on its third hit (the first two only stir it), roars, and attacks WAKE_MS later', () => {
    const r = hitBoss(hitBoss(hitBoss(newBoss(1), 'star', 800).boss, 'star', 900).boss, 'star', 1000)
    expect(r.boss.dormant).toBe(false)
    expect(kinds(r.events)).toEqual(expect.arrayContaining(['wake', 'roar']))
    const after = run(r.boss, 1000, 1000 + WAKE_MS + 200, () => [T(0)])
    const tele = after.events.find((e) => e.kind === 'telegraph')!
    expect(tele.now).toBeGreaterThanOrEqual(1000 + WAKE_MS)
  })
})

describe('light shafts', () => {
  it('has none in phase 1, one in phase 2, two in phase 3', () => {
    expect(hitBoss(newBoss(1), 'star', 0).boss.shafts).toHaveLength(0)
    expect(toPhase(newBoss(1), 2).shafts).toHaveLength(1)
    expect(toPhase(newBoss(1), 3).shafts).toHaveLength(2)
  })
  it('blinds a fighter in its beam and lashes at it on a short wind-up', () => {
    const b = toPhase(newBoss(1), 2)
    const s = b.shafts[0]
    // stand right in the beam as it is at t = 5000
    const inBeam = (now: number) => [T(0, add(C, scale(shaftDir(s, now), 70)))]
    const r = run(b, 5000, 5000, inBeam)
    expect(r.events).toContainEqual(expect.objectContaining({ kind: 'blind', fighterId: 0 }))
    const tele = r.events.find((e) => e.kind === 'telegraph')!
    if (tele.kind !== 'telegraph') throw 0
    expect(tele.attack).toBe('tendril')
    expect(tele.targetId).toBe(0)
    expect(tele.ms).toBe(BLIND_WINDUP_MS)
  })
  it('blinds the same fighter at most once per cooldown', () => {
    const b = toPhase(newBoss(1), 2)
    const s = b.shafts[0]
    const r = run(b, 5000, 5000 + BLIND_COOLDOWN_MS - 200, (now) => [T(0, add(C, scale(shaftDir(s, now), 70)))])
    expect(r.events.filter((e) => e.kind === 'blind')).toHaveLength(1)
  })
  it('leaves a fighter outside the beam alone', () => {
    const b = toPhase(newBoss(1), 2)
    const s = b.shafts[0]
    const away = (now: number) => [T(0, add(C, scale(shaftDir(s, now + 20000), 70)))]
    expect(kinds(run(b, 5000, 5000, away).events)).not.toContain('blind')
  })
})
