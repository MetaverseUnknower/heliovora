import { describe, expect, it } from 'vitest'
import { ARENA } from '../src/shared/arena'
import { addCrew, Boss, BossEvent, bossHpFor, hitBoss, hitTendril, newBoss as sleeping, stepBoss, Target } from '../src/shared/boss'

/** these tests are about the fight itself: start with the star already awake */
const newBoss = (crewed: number): Boss => ({ ...sleeping(crewed), dormant: false })
import {
  BOSS_HP_PER_FIGHTER, CATCH_R, EVERY_MS, HELD_MAX_MS, HIT_DMG, INHALE_MS, OPEN_MS, ROAR_MS, SURGE_FLARES, SURGE_MS, WINDUP_MS
} from '../src/shared/tuning'

const C = ARENA.center
const zero = { x: 0, y: 0, z: 0 }
const T = (id: number, o: Partial<Target> = {}): Target => ({ id, pos: { x: C.x + 60, y: C.y, z: C.z + id * 10 }, vel: zero, rolling: false, alive: true, ...o })
// rnd 0 always picks the first attack (a tendril)
const tendrilRnd = () => 0
const flareRnd = () => 0.6
const inhaleRnd = () => 0.95

function run(b: Boss, from: number, to: number, targets: Target[] | ((now: number) => Target[]), rnd = tendrilRnd) {
  const events: (BossEvent & { now: number })[] = []
  for (let now = from; now <= to; now += 100) {
    const r = stepBoss(b, now, typeof targets === 'function' ? targets(now) : targets, rnd)
    b = r.boss
    for (const e of r.events) events.push({ ...e, now })
  }
  return { boss: b, events }
}
const kinds = (es: { kind: string }[]) => es.map((e) => e.kind)

describe('the attack cycle', () => {
  it('telegraphs soon after it first sees a target', () => {
    const { events } = run(newBoss(1), 0, EVERY_MS[0], [T(0)])
    expect(kinds(events)).toContain('telegraph')
  })
  it('aims a tendril where the target will be, and grabs it if it holds its course', () => {
    const moving = T(0, { vel: { x: 0, y: 0, z: 20 } })
    const r1 = run(newBoss(1), 0, 3000, [moving])
    const tele = r1.events.find((e) => e.kind === 'telegraph')!
    if (tele.kind !== 'telegraph') throw 0
    expect(tele.attack).toBe('tendril')
    expect(tele.aim.z).toBeCloseTo(moving.pos.z + 20 * (WINDUP_MS[0] / 1000))
    // it stays right on the aim point: caught
    const onAim = T(0, { pos: tele.aim })
    const r2 = run(r1.boss, 3100, 3100 + WINDUP_MS[0], [onAim])
    expect(kinds(r2.events)).toContain('grab')
    expect(r2.boss.grabs.map((g) => g.fighterId)).toEqual([0])
  })
  it('misses a target that rolled or turned away, and opens the core either way', () => {
    const r1 = run(newBoss(1), 0, 3000, [T(0)])
    const tele = r1.events.find((e) => e.kind === 'telegraph')!
    if (tele.kind !== 'telegraph') throw 0
    const rolled = run(r1.boss, 3100, 3100 + WINDUP_MS[0], [T(0, { pos: tele.aim, rolling: true })])
    expect(kinds(rolled.events)).not.toContain('grab')
    expect(kinds(rolled.events)).toContain('open')
  })
  // playtest (Nov 28): in a 5-minute fight it never caught anyone. It aimed once, at where you'd be flying dead
  // straight, and every pilot is always turning. Now the tip tracks you through the wind-up at TENDRIL_TRACK.
  const steering = (from: number, turnDegPerS: number, speed: number) => (now: number): Target[] => {
    const t = (now - from) / 1000
    const a = (turnDegPerS * Math.PI / 180) * t
    const r = turnDegPerS ? speed / (turnDegPerS * Math.PI / 180) : 0
    const pos = turnDegPerS
      ? { x: C.x + 90 - r + r * Math.cos(a), y: C.y, z: C.z + r * Math.sin(a) }
      : { x: C.x + 90, y: C.y, z: C.z + speed * t }
    const vel = turnDegPerS ? { x: -speed * Math.sin(a), y: 0, z: speed * Math.cos(a) } : { x: 0, y: 0, z: speed }
    return [T(0, { pos, vel })]
  }
  it('catches a pilot who keeps turning (as everyone does)', () => {
    const r = run(newBoss(1), 0, 9000, steering(0, 35, 25))
    expect(kinds(r.events)).toContain('grab')
  })
  it('misses a pilot who breaks hard when it reaches: a sharp turn and a boost outrun the tip', () => {
    // cruising north when it telegraphs; then straight away to the west, boosting
    let breakAt = -1
    const targets = (now: number): Target[] => {
      if (breakAt < 0) return steering(0, 0, 25)(now)
      const t = (now - breakAt) / 1000
      const at = steering(0, 0, 25)(breakAt)[0].pos
      return [T(0, { pos: { x: at.x - 42 * t, y: at.y, z: at.z }, vel: { x: -42, y: 0, z: 0 } })]
    }
    let b = newBoss(1)
    const events: { kind: string }[] = []
    for (let now = 0; now <= 6000; now += 100) {
      const r = stepBoss(b, now, targets(now), tendrilRnd)
      b = r.boss
      for (const e of r.events) {
        events.push(e)
        if (e.kind === 'telegraph' && breakAt < 0) breakAt = now
      }
    }
    expect(kinds(events)).toContain('telegraph')
    expect(kinds(events)).not.toContain('grab')
    expect(kinds(events)).toContain('open')
  })
  it('keeps the core open for OPEN_MS, then closes it', () => {
    const r = run(newBoss(1), 0, 12000, [T(0, { rolling: true })])
    const open = r.events.find((e) => e.kind === 'open')!
    const close = r.events.find((e) => e.kind === 'close')!
    expect(close.now - open.now).toBeGreaterThanOrEqual(OPEN_MS)
    expect(close.now - open.now).toBeLessThanOrEqual(OPEN_MS + 100)
  })
  it('faces the target it attacks', () => {
    const r = run(newBoss(2), 0, 3000, [T(0), T(1)])
    const tele = r.events.find((e) => e.kind === 'telegraph')!
    if (tele.kind !== 'telegraph') throw 0
    expect(r.boss.faceId).toBe(tele.targetId)
  })
  it('takes full damage in the open core, 5% otherwise', () => {
    const b = newBoss(1)
    const closed = hitBoss(b, 'core', 0).boss
    expect(b.hp - closed.hp).toBeCloseTo(HIT_DMG * 0.05)
    const star = hitBoss({ ...b, open: true }, 'star', 0).boss
    expect(b.hp - star.hp).toBeCloseTo(HIT_DMG * 0.05)
    const open = hitBoss({ ...b, open: true }, 'core', 0).boss
    expect(b.hp - open.hp).toBeCloseTo(HIT_DMG)
  })
})

describe('temper', () => {
  it('roars into phase 2 below 66%, chains attacks, and winds up faster', () => {
    let b = newBoss(1)
    b = { ...b, open: true }
    let roared: BossEvent[] = []
    while (b.hp / b.maxHp >= 0.66) {
      const r = hitBoss(b, 'core', 0)
      b = r.boss
      roared = roared.concat(r.events.filter((e) => e.kind === 'roar'))
    }
    expect(b.phase).toBe(2)
    expect(roared).toHaveLength(1)
    b = { ...b, open: false, openUntil: 0, nextAt: 0 }
    const r = run(b, 100, 6000, [T(0, { rolling: true })])
    const teles = r.events.filter((e) => e.kind === 'telegraph')
    const firstOpen = r.events.find((e) => e.kind === 'open')!
    // two attacks before the first opening
    expect(teles.filter((e) => e.now < firstOpen.now)).toHaveLength(2)
    const t0 = teles[0]
    if (t0.kind !== 'telegraph') throw 0
    expect(t0.ms).toBe(WINDUP_MS[1])
  })
  it('in phase 3 sends two tendrils at two fighters', () => {
    const b = { ...newBoss(2), phase: 3 as const, hp: 50, nextAt: 0 }
    const r = run(b, 100, 500, [T(0), T(1)])
    const teles = r.events.filter((e) => e.kind === 'telegraph')
    expect(teles).toHaveLength(2)
    expect(new Set(teles.map((e) => (e.kind === 'telegraph' ? e.targetId : -1))).size).toBe(2)
  })
})

describe('phase 3: the star turned into a weapon (spec: "constant flares")', () => {
  const volleys = (es: (BossEvent & { now: number })[]) => [...new Set(es.filter((e) => e.kind === 'flare').map((e) => e.now))]
  // open for the whole window, so no scheduled attack (and no scheduled flare) can be what throws them
  const opened = (phase: 1 | 2 | 3): Boss => ({ ...newBoss(1), phase, hp: 50, open: true, openUntil: 1e9, nextAt: 1e9, surgeAt: 0 })
  it('throws a volley every SURGE_MS, even while its rift is open', () => {
    const r = run(opened(3), 0, SURGE_MS * 3 - 100, [T(0)])
    expect(volleys(r.events)).toHaveLength(3)
    expect(r.events.filter((e) => e.kind === 'flare')).toHaveLength(3 * SURGE_FLARES)
  })
  it('never in phases 1 and 2', () => {
    for (const phase of [1, 2] as const) expect(volleys(run(opened(phase), 0, SURGE_MS * 3, [T(0)]).events)).toHaveLength(0)
  })
  it('aims at a fighter it isn\'t holding, while there is one', () => {
    const b = { ...opened(3), grabs: [{ fighterId: 0, tendrilHp: 9, since: 0 }] }
    // the held fighter on the star's +x side, the free one on its -x side
    const free = T(1, { pos: { x: C.x - 60, y: C.y, z: C.z } })
    const r = run(b, 0, HELD_MAX_MS - 100, [T(0), free]) // while the grab lasts
    for (const e of r.events) if (e.kind === 'flare') expect(e.dir.x).toBeLessThan(0)
    expect(volleys(r.events).length).toBeGreaterThan(0)
  })
  it('starts once the phase-3 roar is over', () => {
    let b: Boss = { ...newBoss(1), open: true, openUntil: 1e9, nextAt: 1e9 }
    while (b.phase < 3) b = hitBoss(b, 'core', 0).boss
    const r = run(b, 0, ROAR_MS + SURGE_MS + 100, [T(0)])
    const first = volleys(r.events)[0]
    expect(first).toBeGreaterThanOrEqual(ROAR_MS)
    expect(first).toBeLessThanOrEqual(ROAR_MS + SURGE_MS)
  })
})

describe('grabs', () => {
  const held = (): Boss => ({ ...newBoss(1), grabs: [{ fighterId: 0, tendrilHp: 12, since: 0 }], nextAt: 1e9 })
  it('6 gun hits snap a tendril; alone it takes 12 struggles', () => {
    let b = held()
    let ev: BossEvent[] = []
    for (let i = 0; i < 6; i++) ({ boss: b, events: ev } = hitTendril(b, 0, 'gun'))
    expect(ev).toContainEqual({ kind: 'release', fighterId: 0, how: 'shot' })
    b = held()
    for (let i = 0; i < 11; i++) b = hitTendril(b, 0, 'struggle').boss
    expect(b.grabs).toHaveLength(1)
    const last = hitTendril(b, 0, 'struggle')
    expect(last.events).toContainEqual({ kind: 'release', fighterId: 0, how: 'struggled' })
  })
  it('lets go after HELD_MAX_MS', () => {
    const r = run(held(), 0, HELD_MAX_MS + 100, [T(0)])
    expect(r.events).toContainEqual(expect.objectContaining({ kind: 'release', fighterId: 0, how: 'timeout' }))
  })
})

describe('inhale and flares', () => {
  it('inhales for INHALE_MS', () => {
    const r = run(newBoss(1), 0, 5000, [T(0)], inhaleRnd)
    const inh = r.events.find((e) => e.kind === 'inhale')!
    expect(inh).toBeDefined()
    expect(r.boss.inhaleUntil).toBe(inh.now + INHALE_MS)
  })
  it('flings 3–5 flares toward the fighters', () => {
    const r = run(newBoss(1), 0, 5000, [T(0)], flareRnd)
    const flares = r.events.filter((e) => e.kind === 'flare')
    expect(flares.length).toBeGreaterThanOrEqual(3)
    expect(flares.length).toBeLessThanOrEqual(5)
    for (const f of flares) if (f.kind === 'flare') expect(f.dir.x).toBeGreaterThan(0.5) // the target is east
  })
})

describe('targets that go away (Review Focus 3)', () => {
  it('cancels a wind-up on a target that died or left, and still opens', () => {
    const r1 = run(newBoss(1), 0, 3000, [T(0)])
    expect(r1.boss.windups).toHaveLength(1)
    const dead = run(r1.boss, 3100, 3300, [T(0, { alive: false })])
    expect(dead.boss.windups).toHaveLength(0)
    expect(kinds(dead.events)).toContain('open')
    expect(kinds(dead.events)).not.toContain('grab')
    const left = run(r1.boss, 3100, 3300, [])
    expect(left.boss.windups).toHaveLength(0)
    expect(kinds(left.events)).toContain('open')
  })
  it('releases a held fighter that is gone', () => {
    const b: Boss = { ...newBoss(1), grabs: [{ fighterId: 0, tendrilHp: 12, since: 0 }], nextAt: 1e9 }
    const r = run(b, 100, 200, [T(0, { alive: false })])
    expect(r.events).toContainEqual(expect.objectContaining({ kind: 'release', fighterId: 0, how: 'gone' }))
  })
  it('idles with no targets', () => {
    expect(kinds(run(newBoss(1), 0, 20000, []).events)).not.toContain('telegraph')
  })
})

describe('death and crew', () => {
  it('dies once, letting everything go', () => {
    let b: Boss = { ...newBoss(1), hp: 0.5, open: true, grabs: [{ fighterId: 0, tendrilHp: 12, since: 0 }] }
    const r = hitBoss(b, 'core', 0)
    expect(kinds(r.events)).toContain('dead')
    expect(r.events).toContainEqual(expect.objectContaining({ kind: 'release', fighterId: 0 }))
    expect(r.boss.grabs).toHaveLength(0)
    expect(r.boss.windups).toHaveLength(0)
    b = r.boss
    expect(kinds(hitBoss({ ...b, open: true }, 'core', 1).events)).not.toContain('dead')
    expect(kinds(run(b, 0, 10000, [T(0)]).events)).toHaveLength(0)
  })
  it('scales health with the crew, keeping the fraction', () => {
    expect(newBoss(3).maxHp).toBe(bossHpFor(3))
    const b = addCrew({ ...newBoss(1), hp: BOSS_HP_PER_FIGHTER / 2 }, 2)
    expect(b.maxHp).toBe(bossHpFor(2))
    expect(b.hp).toBeCloseTo(bossHpFor(2) / 2)
  })
  it('each fighter after the first adds half as much (playtest: "make multiplayer games a little less difficult ... always someone who is figuring out the flight controls")', () => {
    expect(bossHpFor(1)).toBe(BOSS_HP_PER_FIGHTER) // solo as before
    expect(bossHpFor(2)).toBe(BOSS_HP_PER_FIGHTER * 1.25)
    expect(bossHpFor(5)).toBe(BOSS_HP_PER_FIGHTER * 2)
    expect(bossHpFor(0)).toBe(BOSS_HP_PER_FIGHTER)
  })
})

describe('the rift waits for whoever it caught (playtest: lost at 70%, 17 grabs; the rift opened while you were held)', () => {
  it('stays open while anyone is held, and gives the full OPEN_MS from the release', () => {
    let b: Boss = { ...newBoss(1), open: true, openUntil: OPEN_MS, nextAt: 1e9, grabs: [{ fighterId: 0, tendrilHp: 12, since: 0 }] }
    const targets = [T(0)]
    for (let now = 0; now <= OPEN_MS + 2000; now += 100) b = stepBoss(b, now, targets, tendrilRnd).boss
    expect(b.open).toBe(true) // still held at OPEN_MS + 2 s: still open
    const freedAt = OPEN_MS + 2000
    b = { ...b, grabs: [] } // it broke free
    for (let now = freedAt + 100; now < freedAt + OPEN_MS - 100; now += 100) b = stepBoss(b, now, targets, tendrilRnd).boss
    expect(b.open).toBe(true) // the full window after the release
    for (let now = freedAt + OPEN_MS; now <= freedAt + OPEN_MS + 200; now += 100) b = stepBoss(b, now, targets, tendrilRnd).boss
    expect(b.open).toBe(false)
  })
})

describe('waking (playtest: "a lightless black mass for the first three shots ... the first three shots wake it up")', () => {
  it('sleeps through two hits, stirring; the third wakes it', () => {
    let b = sleeping(1)
    for (let k = 1; k <= 2; k++) {
      const r = hitBoss(b, 'star', 1000 * k)
      b = r.boss
      expect(b.dormant).toBe(true)
      expect(r.events).toContainEqual({ kind: 'stir', n: k })
    }
    const r = hitBoss(b, 'star', 3000)
    expect(r.boss.dormant).toBe(false)
    expect(kinds(r.events)).toContain('wake')
  })
})

describe('the rift (playtest: "the rift should ideally stay in place ... open up on a certain side of the planet, and maybe aggro whoever has done the most damage")', () => {
  it('opens on the side facing whoever has done the most damage, and stays there while they fly round it', () => {
    const top = T(1, { pos: { x: C.x, y: C.y, z: C.z + 90 }, threat: 40 })
    const low = T(0, { pos: { x: C.x + 90, y: C.y, z: C.z }, threat: 5 })
    let b = { ...newBoss(2), nextAt: 0 }
    let r = run(b, 0, 30_000, [top, low], flareRnd)
    const opened = r.events.find((e) => e.kind === 'open')
    expect(opened).toBeDefined()
    b = r.boss
    expect(b.riftDir.z).toBeGreaterThan(0.95) // toward the top damage-dealer, at +z
    // it doesn't follow: everyone moves, the rift stays put while it's open
    const moved = [T(1, { pos: { x: C.x - 90, y: C.y, z: C.z }, threat: 40 }), low]
    const before = b.riftDir
    if (b.open) {
      r = run(b, 30_100, 30_500, moved, flareRnd)
      expect(r.boss.riftDir).toEqual(before)
    }
  })
  it('its attacks go for whoever has done the most damage', () => {
    const r = run({ ...newBoss(3), nextAt: 0 }, 0, 200, [T(0, { threat: 1 }), T(1, { threat: 50 }), T(2, { threat: 3 })])
    const tele = r.events.find((e) => e.kind === 'telegraph') as { targetId: number } | undefined
    expect(tele?.targetId).toBe(1)
  })
})
