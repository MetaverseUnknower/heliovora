// The possessed star (pure). It picks a fighter, winds up an attack you can see coming (a tendril reaching for where
// you'll be, a volley of flares, or a great inhale that drags everyone in), and when the attack has resolved, hit or
// miss, its core opens for a few seconds: that is when it can be hurt. Below 66% it roars, then chains two attacks
// before opening; below 33% wind-ups are shortest, tendrils reach for two fighters at once, and flares keep coming.
import { ARENA } from './arena'
import { forward } from './flight'
import { BLIND_COOLDOWN_MS, BLIND_MS, BLIND_WINDUP_MS, BOSS_HP_PER_FIGHTER, CATCH_R, CLOSED_DMG, EVERY_MS, FIRST_MS, FLARE_SPEED, FLARE_SPREAD, HELD_MAX_MS, HIT_DMG, INHALE_MS, OPEN_MS, PHASE_AT, RAM_DMG, RAM_MIN, ROAR_MS, SHAFT_HALF_DEG, SURGE_FLARES, SURGE_MS, SHAFT_RATE, TEAM_HP_EXTRA, TENDRIL_HP, TENDRIL_TRACK, VMAX, WAKE_HITS, WAKE_MS, WEIGHTS, WINDUP_MS } from './tuning'
import { add, dist, dot, len, norm, scale, sub, Vec3 } from './vec'

export type Target = { id: number; pos: Vec3; vel: Vec3; rolling: boolean; alive: boolean; threat?: number } // threat: damage it has done (aggro)
export type Attack = 'tendril' | 'inhale' | 'flare'
/** trackAt: when a tendril's aim last moved (it tracks its target through the wind-up). */
export type Windup = { attack: Attack; targetId: number; aim: Vec3; at: number; ms: number; trackAt?: number }
export type Grab = { fighterId: number; tendrilHp: number; since: number }
/** A beam of starlight from a crack, sweeping round: direction forward(yaw0 + rate·(t − t0)/1000, pitch). */
export type Shaft = { yaw0: number; pitch: number; rate: number; t0: number }
export const shaftDir = (s: Shaft, t: number): Vec3 => forward(s.yaw0 + (s.rate * (t - s.t0)) / 1000, s.pitch)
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
  dormant: boolean // asleep until WAKE_HITS shots
  stirs: number // shots taken asleep
  riftDir: Vec3 // where on the sphere the rift opens (unit, from the centre): fixed for each opening
  shafts: Shaft[]
  blindUntil: Record<number, number>
  /** phase 3: when its next flare volley comes (SURGE_MS apart) */
  surgeAt: number
}
export type ReleaseHow = 'shot' | 'struggled' | 'timeout' | 'gone' | 'reeled' // reeled: let go as it reels from a rift kamikaze
export type BossEvent =
  | { kind: 'telegraph'; attack: Attack; targetId: number; aim: Vec3; ms: number }
  | { kind: 'grab'; fighterId: number }
  | { kind: 'dodged'; fighterId: number } // a tendril struck where it was, but it was rolling (achievements.ts)
  | { kind: 'release'; fighterId: number; how: ReleaseHow }
  | { kind: 'inhale'; ms: number }
  | { kind: 'flare'; origin: Vec3; dir: Vec3; speed: number; at: number; spread: number }
  | { kind: 'open'; ms: number }
  | { kind: 'stir'; n: number } // a shot while it sleeps (WAKE_HITS wake it)
  | { kind: 'close' }
  | { kind: 'roar'; phase: number }
  | { kind: 'hurt'; amount: number; core: boolean }
  | { kind: 'dead' }
  | { kind: 'wake' }
  | { kind: 'blind'; fighterId: number; ms: number }

type Out = { boss: Boss; events: BossEvent[] }

export function newBoss(crewed: number): Boss {
  const maxHp = bossHpFor(crewed)
  return {
    hp: maxHp, maxHp, phase: 1, open: false, openUntil: 0, nextAt: -1, windups: [], grabs: [], inhaleUntil: 0,
    faceId: -1, chained: false, turn: 0, dead: false, dormant: true, stirs: 0, riftDir: { x: 0, y: 0, z: -1 }, shafts: [], blindUntil: {},
    surgeAt: 0
  }
}

/** Its health for this many crewed fighters: the first counts in full, each one after adds a quarter (TEAM_HP_EXTRA) (playtest: "can we make
 *  multiplayer games a little less difficult? Seems to always be someone who is figuring out the flight controls and
 *  can't figure out how to shoot"): a beginner no longer adds as much as a sharp pilot. Solo is as it was. */
export const bossHpFor = (crewed: number) => BOSS_HP_PER_FIGHTER * (1 + TEAM_HP_EXTRA * (Math.max(1, crewed) - 1))

export function addCrew(b: Boss, crewed: number): Boss {
  const maxHp = bossHpFor(crewed)
  return { ...b, maxHp, hp: (b.hp / b.maxHp) * maxHp }
}

function pickAttack(phase: number, rnd: () => number): Attack {
  const [t, f] = WEIGHTS[phase - 1]
  const r = rnd()
  return r < t ? 'tendril' : r < t + f ? 'flare' : 'inhale'
}

/** Rotate through the live fighters, preferring ones it isn't already holding. */
// aggro (playtest: "maybe aggro whoever has done the most damage"): its first pick is whoever has hurt it most
// (taking turns among the rest, and among everyone until anyone has)
const topThreat = (ts: Target[]) => ts.reduce<Target | undefined>((m, t) => ((t.threat ?? 0) > (m?.threat ?? 0) ? t : m), undefined)
function pickTargets(b: Boss, live: Target[], n: number): Target[] {
  const free = live.filter((t) => !b.grabs.some((g) => g.fighterId === t.id))
  const pool = free.length ? free : live
  const out: Target[] = []
  const top = topThreat(pool)
  if (top) out.push(top)
  const rest = pool.filter((t) => t !== top)
  for (let i = 0; out.length < Math.min(n, pool.length); i++) out.push(rest[(b.turn + i) % rest.length])
  return out
}

function begin(b: Boss, now: number, live: Target[], rnd: () => number, ev: BossEvent[], blindside?: Target): Boss {
  const attack = blindside ? 'tendril' : pickAttack(b.phase, rnd)
  const ms = blindside ? BLIND_WINDUP_MS : WINDUP_MS[b.phase - 1]
  const targets = blindside ? [blindside] : pickTargets(b, live, attack === 'tendril' && b.phase === 3 ? 2 : 1)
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

// the rift opens on the side facing whoever has hurt it most (or its last target), and stays there while it's open
// (playtest: "the rift should ideally stay in place to make it harder, rather than being a billboard")
function openCore(b: Boss, now: number, ev: BossEvent[], live: Target[] = []): Boss {
  ev.push({ kind: 'open', ms: OPEN_MS })
  const at = topThreat(live) ?? live.find((t) => t.id === b.faceId) ?? live[0]
  const riftDir = at ? norm(sub(at.pos, ARENA.center)) : b.riftDir
  return { ...b, open: true, openUntil: now + OPEN_MS, chained: false, riftDir }
}

/** Where a shot from `from` at `speed` meets something at `p` moving at `v` (the earliest meeting), or `p` itself when
 *  it can't catch it. */
export function intercept(from: Vec3, p: Vec3, v: Vec3, speed: number): Vec3 {
  const d = sub(p, from)
  const a = dot(v, v) - speed * speed
  const b = 2 * dot(d, v)
  const c = dot(d, d)
  let t = -1
  if (Math.abs(a) < 1e-6) t = b < 0 ? -c / b : -1
  else {
    const disc = b * b - 4 * a * c
    if (disc >= 0) {
      const r = Math.sqrt(disc)
      const ts = [(-b - r) / (2 * a), (-b + r) / (2 * a)].filter((x) => x > 0)
      if (ts.length) t = Math.min(...ts)
    }
  }
  return t > 0 ? add(p, scale(v, t)) : p
}

// a volley leads its target, aimed where it'll be if it holds its course (playtest logs: ~50 runs, flare damage 0 in
// nearly all; aimed where you were, a 40 m/s flare arrived 60-200 m behind you). Turning off your line or a roll
// dodges it, as the design has it.
function flares(target: Target, now: number, rnd: () => number, ev: BossEvent[], n = 3 + Math.floor(rnd() * 3)) {
  const origin = add(ARENA.center, scale(norm(sub(target.pos, ARENA.center)), ARENA.starR))
  for (let i = 0; i < n; i++) {
    const s = (FLARE_SPREAD * Math.PI) / 180
    // the first flies dead on your line; the rest fan out round it (the spread alone, ±12°, put a flare 40 m off at
    // 200 m, against a 3 m hit: almost none ever landed)
    const k = i === 0 ? 0 : 1
    const jitter = { x: (rnd() - 0.5) * 2 * s * k, y: (rnd() - 0.5) * 2 * s * k, z: (rnd() - 0.5) * 2 * s * k }
    // this flare leaves i × 150 ms after the first: lead from where the target will be then
    const leaves = add(target.pos, scale(target.vel, (i * 150) / 1000))
    const dir = norm(add(norm(sub(intercept(origin, leaves, target.vel, FLARE_SPEED), origin)), jitter))
    ev.push({ kind: 'flare', origin, dir, speed: FLARE_SPEED, at: now + i * 150, spread: FLARE_SPREAD })
  }
}

export function stepBoss(b: Boss, now: number, targets: Target[], rnd: () => number): Out {
  if (b.dead || b.dormant) return { boss: b, events: [] }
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
        // a tendril's tip follows its target, at TENDRIL_TRACK, toward where it will be when the wind-up ends:
        // steady turns can't shake it; a roll, or a hard break with a boost, can
        if (w.attack === 'tendril') {
          const step = (TENDRIL_TRACK * (now - (w.trackAt ?? w.at))) / 1000
          const goal = add(t.pos, scale(t.vel, (w.at + w.ms - now) / 1000))
          const gap = sub(goal, w.aim)
          const g = len(gap)
          left.push({ ...w, aim: g <= step ? goal : add(w.aim, scale(gap, step / g)), trackAt: now })
        } else left.push(w)
        continue
      }
      if (w.attack === 'tendril') {
        const onIt = dist(t.pos, w.aim) <= CATCH_R && !b.grabs.some((g) => g.fighterId === t.id)
        const caught = !t.rolling && onIt
        if (onIt && t.rolling) ev.push({ kind: 'dodged', fighterId: t.id })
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
      else b = openCore(b, now, ev, live)
    }
  } else if (b.open) {
    // it waits for whoever it caught: open while anyone is held, the full window from the last release (playtest:
    // the rift opened as you were caught, and you spent it struggling)
    if (b.grabs.length) b = { ...b, openUntil: Math.max(b.openUntil, now + OPEN_MS) }
    if (now >= b.openUntil) {
      ev.push({ kind: 'close' })
      b = { ...b, open: false, nextAt: now + EVERY_MS[b.phase - 1] }
    }
  } else if (live.length && b.nextAt >= 0 && now >= b.nextAt) b = begin(b, now, live, rnd, ev)

  // phase 3: flares keep coming, open or not, at someone it isn't already holding (taking turns)
  if (b.phase === 3 && live.length && now >= b.surgeAt) {
    const free = live.filter((t) => !b.grabs.some((g) => g.fighterId === t.id))
    const pool = free.length ? free : live
    flares(pool[Math.floor(now / SURGE_MS) % pool.length], now, rnd, ev, SURGE_FLARES)
    b = { ...b, surgeAt: now + SURGE_MS }
  }

  // starlight from its cracks blinds whoever it sweeps over, and a blinded fighter is its opening
  const cos = Math.cos((SHAFT_HALF_DEG * Math.PI) / 180)
  for (const t of live) {
    if (now < (b.blindUntil[t.id] ?? 0)) continue
    const to = norm(sub(t.pos, ARENA.center))
    if (!b.shafts.some((s) => dot(shaftDir(s, now), to) >= cos)) continue
    ev.push({ kind: 'blind', fighterId: t.id, ms: BLIND_MS })
    b = { ...b, blindUntil: { ...b.blindUntil, [t.id]: now + BLIND_COOLDOWN_MS } }
    const idle = !b.open && !b.windups.length && !b.grabs.some((g) => g.fighterId === t.id)
    if (idle) b = begin(b, now, live, rnd, ev, t)
  }

  return { boss: b, events: ev }
}

/** How much a fighter flying into the star at `speed` m/s tears off it. */
export const ramDamage = (speed: number) => Math.max(0, Math.min(1, (speed - RAM_MIN) / (VMAX - RAM_MIN))) * RAM_DMG

/** Rammed in the rift (run.ts): it reels for `ms`, letting go of everyone it holds, its rift shut, nothing coming. */
export function reel(b: Boss, now: number, ms: number): Out {
  const ev: BossEvent[] = b.grabs.map((g) => ({ kind: 'release' as const, fighterId: g.fighterId, how: 'reeled' as const }))
  if (b.open) ev.push({ kind: 'close' })
  return { boss: { ...b, grabs: [], windups: [], open: false, openUntil: 0, inhaleUntil: 0, nextAt: now + ms + WAKE_MS, surgeAt: Math.max(b.surgeAt, now + ms + WAKE_MS) }, events: ev }
}

/** A hit: a shot into the open core, a shot off the closed star, or (`dmg`) a fighter flown into it. */
export function hitBoss(b: Boss, part: 'core' | 'star', now: number, dmg?: number): Out {
  if (b.dead) return { boss: b, events: [] }
  const core = part === 'core' && b.open
  const amount = dmg ?? (core ? HIT_DMG : HIT_DMG * CLOSED_DMG)
  const hp = Math.max(0, b.hp - amount)
  const ev: BossEvent[] = [{ kind: 'hurt', amount, core }]
  if (b.dormant) {
    // asleep it only stirs; the third shot wakes it (playtest: "the first three shots 'wake it up'")
    const stirs = b.stirs + 1
    if (stirs < WAKE_HITS) {
      ev.push({ kind: 'stir', n: stirs })
      b = { ...b, stirs }
    } else {
      ev.push({ kind: 'wake' }, { kind: 'roar', phase: 1 })
      b = { ...b, stirs, dormant: false, nextAt: now + WAKE_MS }
    }
  }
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
    const shafts = [...next.shafts]
    while (shafts.length < phase - 1)
      shafts.push({ yaw0: 70 + shafts.length * 180, pitch: shafts.length ? 22 : 0, rate: shafts.length ? -SHAFT_RATE : SHAFT_RATE, t0: now })
    next = { ...next, phase, shafts, nextAt: Math.max(next.nextAt, now + ROAR_MS), surgeAt: now + ROAR_MS }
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
