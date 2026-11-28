// A simulated solo run: one bot pilot circles the star, fires into the core whenever it opens, dodges most tendrils,
// struggles free when caught, and takes some of the flares. It should win in about 4 minutes; a bot that never
// dodges should still win, only slower, or lose only after spending the whole reserve.
import { describe, expect, it } from 'vitest'
import { ARENA } from '../src/shared/arena'
import { createRun, RunEvent } from '../src/shared/run'
import { COUNTDOWN_S, FLARE_DMG } from '../src/shared/tuning'

function mulberry(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

type Bot = { dodge: number; aim: number; flareHit: number }
export function simulate(seed: number, bot: Bot) {
  let now = 0
  const events: RunEvent[] = []
  const rnd = mulberry(seed)
  const luck = mulberry(seed * 7 + 1)
  const run = createRun({ now: () => now, rnd, send: (_, ev) => events.push(ev), log: () => {} })
  const C = ARENA.center
  run.board('bot', 0, 'pilot')
  let seq = 0
  let theta = 0
  let fireAt = 0
  let struggleAt = 0
  const decided = new Map<string, boolean>()
  let seen = 0
  while (now < 900_000) {
    now += 50
    run.tick()
    const v = run.runView()
    if (v.phase === 'won' || v.phase === 'lost') return { phase: v.phase, s: (now - v.startedAt) / 1000, reserve: v.reserve }
    for (; seen < events.length; seen++) {
      const e = events[seen]
      if (e.kind === 'relaunch') seq += 1000
      if (e.kind === 'flare' && luck() < bot.flareHit) run.hurt('bot', FLARE_DMG, 'flare')
    }
    const me = run.fighterViews()[0]
    if (v.phase !== 'fighting' || me.state !== 'flying') continue
    theta += (25 / 75) * 0.05
    let pos = { x: C.x + 75 * Math.cos(theta), y: C.y, z: C.z + 75 * Math.sin(theta) }
    const b = run.bossView()
    for (const w of b.windups) {
      if (w.attack !== 'tendril' || w.targetId !== 0) continue
      const key = `${w.at}`
      if (!decided.has(key)) decided.set(key, luck() < bot.dodge)
      const left = w.at + w.ms - now
      if (decided.get(key) && left <= 300 && left > 250) run.rolled('bot')
      if (!decided.get(key) && left <= 150) pos = w.aim // held its course straight into it
    }
    if (now % 100 === 0) run.pose('bot', { ...pos, yaw: 0, pitch: 0, bank: 0, seq: ++seq, t: now })
    if (me.held && now >= struggleAt) {
      struggleAt = now + 250
      run.rolled('bot')
    }
    if (b.dormant && now >= fireAt) {
      fireAt = now + 150
      run.hit('bot', 'star', pos) // wake it
    }
    if (b.open && now >= fireAt) {
      fireAt = now + 150
      if (luck() < bot.aim) run.hit('bot', 'core', pos)
    }
  }
  return { phase: 'timeout', s: Infinity, reserve: -1 }
}

describe('a solo run', () => {
  for (const seed of [1, 2, 3, 4, 5])
    it(`a decent pilot wins in 3–5 minutes (seed ${seed})`, () => {
      const r = simulate(seed, { dodge: 0.7, aim: 0.6, flareHit: 0.3 })
      expect(r.phase).toBe('won')
      expect(r.s).toBeGreaterThanOrEqual(180)
      expect(r.s).toBeLessThanOrEqual(300)
    })
  for (const seed of [1, 2, 3])
    it(`a pilot who never dodges wins slower, or loses only with the reserve spent (seed ${seed})`, () => {
      const r = simulate(seed, { dodge: 0, aim: 0.6, flareHit: 0.6 })
      if (r.phase === 'won') expect(r.s).toBeLessThan(420)
      else {
        expect(r.phase).toBe('lost')
        expect(r.reserve).toBe(0)
      }
    })
  it('launches after the countdown', () => {
    expect(COUNTDOWN_S).toBe(30)
  })
})
