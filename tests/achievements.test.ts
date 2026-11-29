import { beforeEach, describe, expect, it } from 'vitest'
import { ARENA } from '../src/shared/arena'
import { Achievement, DODGES_FOR, slingshotSpeed } from '../src/shared/achievements'
import { BOOST, BOSS_HP_PER_FIGHTER, COUNTDOWN_S, LAUNCH_S, VMAX } from '../src/shared/tuning'
import { fighterTraits } from '../src/shared/fighterTraits'
import { createRun, Run } from '../src/shared/run'

const C = ARENA.center
let now = 0
let run: Run
let got: [string, Achievement][] = []
let wins: { seconds: number; crew: string[] }[] = []
const advance = (s: number) => {
  const end = now + s * 1000
  while (now < end) {
    now += 100
    run.tick()
  }
}
beforeEach(() => {
  now = 0
  got = []
  wins = []
  run = createRun({ now: () => now, rnd: () => 0.99, send: () => {}, log: () => {}, achieve: (a, id) => got.push([a, id]), won: (r) => wins.push(r) })
})
const fly = (a = 'a', fighter = 2) => {
  run.board(a, fighter, 'pilot')
  advance(COUNTDOWN_S + LAUNCH_S + 0.2)
  run.pose(a, { x: C.x + 60, y: C.y, z: C.z, yaw: 0, pitch: 0, bank: 0, seq: 1, t: now })
}
// as run.test.ts wins: shoot the open rift until the star dies
const win = () => {
  run.debugOpen()
  for (let i = 0; i < BOSS_HP_PER_FIGHTER * 2; i++) {
    now += 130
    run.hit('a', 'core', { x: C.x + 60, y: C.y, z: C.z })
    if (run.runView().phase === 'won') break
    run.debugOpen()
  }
}
const has = (a: string, id: Achievement) => got.some(([x, y]) => x === a && y === id)

describe('achievements (playtest: "add leaderboards and achievements")', () => {
  // a pass beside the star at `speed`, 40 m off its surface, then on out (playtest: "slingshotting yourself around the
  // star"): reports 0.1 s apart until it's well clear again
  const dive = (fighter: number, speed: number) => {
    fly('a', fighter)
    const side = C.x + ARENA.starR * 1.05 + 40
    let z = C.z - 60
    for (let k = 2; k < 40; k++) {
      z += speed * 0.1
      now += 100
      run.pose('a', { x: side, y: C.y, z, yaw: 0, pitch: 0, bank: 0, seq: k, t: now })
    }
    return has('a', 'slingshot')
  }
  it('not for diving into it: you have to come back out (playtest: a kamikaze earned SLINGSHOT too)', () => {
    fly('a', 0)
    let z = C.z - (ARENA.starR * 1.05 + 40)
    for (let k = 2; k < 6; k++) {
      z += (slingshotSpeed(0) + 2) * 0.1
      now += 100
      run.pose('a', { x: C.x, y: C.y, z, yaw: 0, pitch: 0, bank: 0, seq: k, t: now })
    }
    run.hurt('a', slingshotSpeed(0) + 2, 'star')
    expect(has('a', 'slingshot')).toBe(false)
  })
  it('the slingshot (playtest: "feels pretty hard to get"): beating your own boost by a margin near the star', () => {
    expect(slingshotSpeed(0)).toBeGreaterThan(BOOST * fighterTraits(0).boostSpeed + 3)
    expect(slingshotSpeed(2)).toBeGreaterThan(BOOST * fighterTraits(2).boostSpeed + 1) // squeezed by the hard cap
    expect(slingshotSpeed(2)).toBeLessThan(VMAX - 1)
    expect(dive(0, slingshotSpeed(0) + 1)).toBe(true)
  })
  it('not for simply boosting past it', () => {
    expect(dive(0, BOOST * fighterTraits(0).boostSpeed + 1)).toBe(false)
  })
  it('the fastest fighter has to beat its own, faster boost', () => {
    expect(dive(2, slingshotSpeed(0) + 1)).toBe(false)
  })
  it('the fastest fighter can still earn it below the hard cap', () => {
    expect(dive(2, slingshotSpeed(2) + 1)).toBe(true)
  })
  it('not for a boost far from the star', () => {
    fly()
    let x = C.x + 400
    for (let k = 2; k < 8; k++) {
      x += 13
      now += 100
      run.pose('a', { x, y: C.y, z: C.z, yaw: 0, pitch: 0, bank: 0, seq: k, t: now })
    }
    expect(has('a', 'slingshot')).toBe(false)
  })
  it('bullseye on a team run (playtest: "bullseye could be earned on a team mission"): a wingmate wakes it, your first shot goes into the rift', () => {
    run.board('b', 0, 'pilot')
    fly('a', 2)
    run.pose('b', { x: C.x - 60, y: C.y, z: C.z, yaw: 0, pitch: 0, bank: 0, seq: 1, t: now })
    for (let k = 0; k < 3; k++) {
      now += 200
      run.hit('b', 'star', { x: C.x - 60, y: C.y, z: C.z })
    }
    now += 200
    run.debugOpen()
    run.hit('a', 'core', { x: C.x + 60, y: C.y, z: C.z })
    expect(has('a', 'bullseye')).toBe(true)
    expect(has('b', 'bullseye')).toBe(false)
  })
  it('no bullseye when your first shot was at the closed star', () => {
    fly()
    run.hit('a', 'star', { x: C.x + 60, y: C.y, z: C.z })
    now += 200
    run.debugOpen()
    run.hit('a', 'core', { x: C.x + 60, y: C.y, z: C.z })
    expect(has('a', 'bullseye')).toBe(false)
  })
  it('bullseye: your first shot of the run lands in the open rift; not if it is a later one', () => {
    fly()
    run.debugOpen()
    run.hit('a', 'core', { x: C.x + 60, y: C.y, z: C.z })
    expect(has('a', 'bullseye')).toBe(true)
  })
  it('escape artist: struggling free', () => {
    fly()
    run.debugGrab(2)
    for (let i = 0; i < 30; i++) {
      now += 300
      run.rolled('a')
    }
    expect(has('a', 'escape')).toBe(true)
  })
  it('wingmate: shooting someone else free; not yourself (you can\'t)', () => {
    run.board('a', 2, 'pilot')
    run.board('b', 1, 'pilot')
    advance(COUNTDOWN_S + LAUNCH_S + 0.2)
    run.pose('a', { x: C.x + 60, y: C.y, z: C.z, yaw: 0, pitch: 0, bank: 0, seq: 1, t: now })
    run.pose('b', { x: C.x + 62, y: C.y, z: C.z, yaw: 0, pitch: 0, bank: 0, seq: 1, t: now })
    run.debugGrab(2)
    for (let i = 0; i < 20; i++) {
      now += 150
      run.hit('b', { tendril: 2 }, { x: C.x + 62, y: C.y, z: C.z })
    }
    expect(has('b', 'wingmate')).toBe(true)
    expect(has('a', 'wingmate')).toBe(false)
  })
  it('a win: victory and the leaderboard entry for the crew; untouched and lone when they hold', () => {
    fly()
    win()
    expect(run.runView().phase).toBe('won')
    expect(has('a', 'victory')).toBe(true)
    expect(has('a', 'lone')).toBe(true)
    expect(has('a', 'untouched')).toBe(true)
    expect(wins).toHaveLength(1)
    expect(wins[0].crew).toEqual(['a'])
    expect(wins[0].seconds).toBeGreaterThanOrEqual(0)
  })
  it('no untouched after a scratch', () => {
    fly()
    run.hurt('a', 3, 'flare')
    win()
    expect(has('a', 'victory')).toBe(true)
    expect(has('a', 'untouched')).toBe(false)
  })
  it(`untouchable: ${DODGES_FOR} tendril strikes dodged`, () => {
    fly()
    for (let i = 0; i < DODGES_FOR; i++) run.debugDodged(2)
    expect(has('a', 'untouchable')).toBe(true)
  })
})
