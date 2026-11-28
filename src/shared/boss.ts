// The possessed star (pure). It picks a fighter, winds up an attack you can see coming (a tendril reaching for where
// you'll be, a volley of flares, or a great inhale that drags everyone in), and when the attack has resolved, hit or
// miss, its core opens for a few seconds: that is when it can be hurt. Below 66% it roars, then chains two attacks
// before opening; below 33% wind-ups are shortest and tendrils reach for two fighters at once.
import { ARENA } from './arena'
import {
  BOSS_HP_PER_FIGHTER, CATCH_R, CLOSED_DMG, EVERY_MS, FIRST_MS, FLARE_SPEED, FLARE_SPREAD, HELD_MAX_MS, HIT_DMG,
  INHALE_MS, OPEN_MS, PHASE_AT, ROAR_MS, TENDRIL_HP, WEIGHTS, WINDUP_MS
} from './tuning'
import { add, dist, norm, scale, sub, Vec3 } from './vec'

export type Target = { id: number; pos: Vec3; vel: Vec3; rolling: boolean; alive: boolean }
export type Attack = 'tendril' | 'inhale' | 'flare'
export type Windup = { attack: Attack; targetId: number; aim: Vec3; at: number; ms: number }
export type Grab = { fighterId: number; tendrilHp: number; since: number }
export type Boss = {
  hp: number
  maxHp: number
  phase: 1 | 2 | 3
  open: boolean
  openUntil: number
  nextAt: number // -1 until it first sees a target
  windups: Windup[]
  grabs: Grab[]
  inhaleUntil: number
  faceId: number
  chained: boolean
  turn: number
  dead: boolean
}
export type ReleaseHow = 'shot' | 'struggled' | 'timeout' | 'gone'
export type BossEvent =
  | { kind: 'telegraph'; attack: Attack; targetId: number; aim: Vec3; ms: number }
  | { kind: 'grab'; fighterId: number }
  | { kind: 'release'; fighterId: number; how: ReleaseHow }
  | { kind: 'inhale'; ms: number }
  | { kind: 'flare'; origin: Vec3; dir: Vec3; speed: number; at: number; spread: number }
  | { kind: 'open'; ms: number }
  | { kind: 'close' }
  | { kind: 'roar'; phase: number }
  | { kind: 'hurt'; amount: number; core: boolean }
  | { kind: 'dead' }

type Out = { boss: Boss; events: BossEvent[] }

export function newBoss(crewed: number): Boss {
  const maxHp = BOSS_HP_PER_FIGHTER * Math.max(1, crewed)
  return {
    hp: maxHp, maxHp, phase: 1, open: false, openUntil: 0, nextAt: -1, windups: [], grabs: [], inhaleUntil: 0,
    faceId: -1, chained: false, turn: 0, dead: false
  }
}

export function addCrew(b: Boss, crewed: number): Boss {
  const maxHp = BOSS_HP_PER_FIGHTER * Math.max(1, crewed)
  return { ...b, maxHp, hp: (b.hp / b.maxHp) * maxHp }
}

function pickAttack(phase: number, rnd: () => number): Attack {
  const [t, f] = WEIGHTS[phase - 1]
  const r = rnd()
  return r < t ? 'tendril' : r < t + f ? 'flare' : 'inhale'
}

/** Rotate through the live fighters, preferring ones it isn't already holding. */
function pickTargets(b: Boss, live: Target[], n: number): Target[] {
  const free = live.filter((t) => !b.grabs.some((g) => g.fighterId === t.id))
  const pool = free.length ? free : live
  const out: Target[] = []
  for (let i = 0; i < Math.min(n, pool.length); i++) out.push(pool[(b.turn + i) % pool.length])
  return out
}

function begin(b: Boss, now: number, live: Target[], rnd: () => number, ev: BossEvent[]): Boss {
  const attack = pickAttack(b.phase, rnd)
  const ms = WINDUP_MS[b.phase - 1]
  const targets = pickTargets(b, live, attack === 'tendril' && b.phase === 3 ? 2 : 1)
  const windups: Windup[] = targets.map((t) => ({
    attack,
    targetId: t.id,
    aim: attack === 'tendril' ? add(t.pos, scale(t.vel, ms / 1000)) : t.pos,
    at: now,
    ms
  }))
  for (const w of windups) ev.push({ kind: 'telegraph', attack: w.attack, targetId: w.targetId, aim: w.aim, ms })
  return { ...b, windups, faceId: targets[0].id, turn: b.turn + 1 }
}

function openCore(b: Boss, now: number, ev: BossEvent[]): Boss {
  ev.push({ kind: 'open', ms: OPEN_MS })
  return { ...b, open: true, openUntil: now + OPEN_MS, chained: false }
}

function flares(target: Target, now: number, rnd: () => number, ev: BossEvent[]) {
  const n = 3 + Math.floor(rnd() * 3)
  const origin = add(ARENA.center, scale(norm(sub(target.pos, ARENA.center)), ARENA.starR))
  for (let i = 0; i < n; i++) {
    const s = (FLARE_SPREAD * Math.PI) / 180
    const jitter = { x: (rnd() - 0.5) * 2 * s, y: (rnd() - 0.5) * 2 * s, z: (rnd() - 0.5) * 2 * s }
    const dir = norm(add(norm(sub(target.pos, origin)), jitter))
    ev.push({ kind: 'flare', origin, dir, speed: FLARE_SPEED, at: now + i * 150, spread: FLARE_SPREAD })
  }
}

export function stepBoss(b: Boss, now: number, targets: Target[], rnd: () => number): Out {
  if (b.dead) return { boss: b, events: [] }
  const ev: BossEvent[] = []
  const live = targets.filter((t) => t.alive)
  const byId = new Map(live.map((t) => [t.id, t]))
  if (b.nextAt < 0) b = live.length ? { ...b, nextAt: now + FIRST_MS } : b

  // grabs end when the fighter is gone, or after HELD_MAX_MS
  const grabs: Grab[] = []
  for (const g of b.grabs) {
    if (!byId.has(g.fighterId)) ev.push({ kind: 'release', fighterId: g.fighterId, how: 'gone' })
    else if (now - g.since >= HELD_MAX_MS) ev.push({ kind: 'release', fighterId: g.fighterId, how: 'timeout' })
    else grabs.push(g)
  }
  b = { ...b, grabs }

  // wind-ups resolve; a wind-up whose target is gone is dropped
  if (b.windups.length) {
    const left: Windup[] = []
    for (const w of b.windups) {
      const t = byId.get(w.targetId)
      if (!t) continue
      if (now - w.at < w.ms) {
        left.push(w)
        continue
      }
      if (w.attack === 'tendril') {
        const caught = !t.rolling && dist(t.pos, w.aim) <= CATCH_R && !b.grabs.some((g) => g.fighterId === t.id)
        if (caught) {
          ev.push({ kind: 'grab', fighterId: t.id })
          b = { ...b, grabs: [...b.grabs, { fighterId: t.id, tendrilHp: TENDRIL_HP, since: now }] }
        }
      } else if (w.attack === 'inhale') {
        ev.push({ kind: 'inhale', ms: INHALE_MS })
        b = { ...b, inhaleUntil: now + INHALE_MS }
      } else flares(t, now, rnd, ev)
    }
    b = { ...b, windups: left }
    if (!left.length) {
      // done: chain a second attack (phase 2 and up), otherwise open up
      if (b.phase >= 2 && !b.chained && live.length) b = { ...begin(b, now, live, rnd, ev), chained: true }
      else b = openCore(b, now, ev)
    }
  } else if (b.open) {
    if (now >= b.openUntil) {
      ev.push({ kind: 'close' })
      b = { ...b, open: false, nextAt: now + EVERY_MS[b.phase - 1] }
    }
  } else if (live.length && b.nextAt >= 0 && now >= b.nextAt) b = begin(b, now, live, rnd, ev)

  return { boss: b, events: ev }
}

export function hitBoss(b: Boss, part: 'core' | 'star', now: number): Out {
  if (b.dead) return { boss: b, events: [] }
  const core = part === 'core' && b.open
  const amount = core ? HIT_DMG : HIT_DMG * CLOSED_DMG
  const hp = Math.max(0, b.hp - amount)
  const ev: BossEvent[] = [{ kind: 'hurt', amount, core }]
  if (hp <= 0) {
    for (const g of b.grabs) ev.push({ kind: 'release', fighterId: g.fighterId, how: 'gone' })
    ev.push({ kind: 'dead' })
    return { boss: { ...b, hp: 0, dead: true, grabs: [], windups: [], open: false }, events: ev }
  }
  const f = hp / b.maxHp
  const phase = (f < PHASE_AT[1] ? 3 : f < PHASE_AT[0] ? 2 : 1) as 1 | 2 | 3
  let next = { ...b, hp }
  if (phase > b.phase) {
    ev.push({ kind: 'roar', phase })
    next = { ...next, phase, nextAt: Math.max(next.nextAt, now + ROAR_MS) }
  }
  return { boss: next, events: ev }
}

export function hitTendril(b: Boss, fighterId: number, by: 'gun' | 'struggle'): Out {
  const g = b.grabs.find((x) => x.fighterId === fighterId)
  if (!g || b.dead) return { boss: b, events: [] }
  const tendrilHp = g.tendrilHp - (by === 'gun' ? 2 : 1)
  if (tendrilHp > 0) return { boss: { ...b, grabs: b.grabs.map((x) => (x === g ? { ...g, tendrilHp } : x)) }, events: [] }
  return {
    boss: { ...b, grabs: b.grabs.filter((x) => x !== g) },
    events: [{ kind: 'release', fighterId, how: by === 'gun' ? 'shot' : 'struggled' }]
  }
}
