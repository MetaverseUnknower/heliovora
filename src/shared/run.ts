// One run of the fight (pure; the server owns it). People board the carrier's five fighters as pilot or copilot; the
// first aboard starts a countdown (a full carrier launches at once). The squadron launches, fights the possessed
// star, and is relaunched from the carrier's reserve when shot down. The run is won when the star dies, and lost when
// the reserve is spent with nobody left flying. Then it resets for the next crew.
import { ARENA } from './arena'
import { addCrew, Boss, BossEvent, hitBoss, hitTendril, newBoss, ramDamage, reel, stepBoss, Target } from './boss'
import { fighterTraits } from './fighterTraits'
import { brokenOf, heatDps } from './heat'
import { Settings } from './settings'
import { Fastest } from './leaderboard'
import { Achievement, DODGES_FOR, KAMIKAZE_RAM, SLINGSHOT_NEAR, SLINGSHOT_OUT_MS, SLINGSHOT_REPORTS, slingshotSpeed } from './achievements'
import { Pose } from './smooth'
import {
  ARC_DPS, CORONA_DPS, COUNTDOWN_S, QUIET_MS, END_S, FIGHTERS, FLARE_DMG, HELD_DPS, HIT_RANGE, HULL, LAUNCH_S, MAX_HITS_PER_S,
  RELAUNCH_S, VMAX, RESERVE_BASE, ROLL_COOLDOWN, ROLL_DODGE_MS, RAM_DMG, RIFT_CUT_MS, RIFT_RAM_FRAC, RIFT_RAM_R, SWAP_MS } from './tuning'
import { add, dist, len, scale, sub, Vec3 } from './vec'

export type Seat = 'pilot' | 'copilot'
export type RunPhase = 'waiting' | 'countdown' | 'launching' | 'fighting' | 'won' | 'lost'
export type FighterStateName = 'hangar' | 'launching' | 'flying' | 'down' | 'out'
export type FighterView = {
  id: number
  pilot: string
  copilot: string
  hull: number
  state: FighterStateName
  downAt: number
  launchAt: number
  held: boolean
  pose: Pose | null
}
export type RunView = { phase: RunPhase; phaseAt: number; countdownEnds: number; reserve: number; startedAt: number; endedAt: number; crewCount: number }
export type BossView = {
  hp: number
  maxHp: number
  phase: number
  open: boolean
  faceId: number
  stirs: number // shots it has taken asleep (three wake it)
  riftDir: Vec3 // where the rift opens on the sphere (fixed for each opening)
  inhale: boolean
  windups: { attack: string; targetId: number; aim: Vec3; ms: number; at: number }[]
  grabs: number[]
  dormant: boolean
  shafts: { yaw0: number; pitch: number; rate: number; t0: number }[]
}
export type RunEvent =
  | Exclude<BossEvent, { kind: 'hurt' }>
  | { kind: 'launch'; fighters: number[] }
  | { kind: 'down'; fighterId: number; star?: boolean; at?: Vec3 } // at: where it was (it breaks apart there); star: it flew into the star (the big explosion)
  | { kind: 'relaunch'; fighterId: number }
  | { kind: 'won' }
  | { kind: 'achieved'; id: Achievement; a?: string; who?: string } // to everyone: `a` (named `who`) just earned it (achievements.ts)
  | { kind: 'records'; fastest: Fastest; wins: { name: string; n: number }[] } // the leaderboards
  | { kind: 'mine'; wins: number; best: number } // to one player: their own record
  | { kind: 'swapAsk'; fighterId: number; by: Seat } // one of a fighter's crew wants to swap seats
  | { kind: 'swapped'; fighterId: number } // they did: the copilot flies, the pilot works the turret
  | { kind: 'riftRam'; fighterId: number; at: Vec3; ms: number } // a kamikaze into the open rift: everyone's cutscene
  | { kind: 'welcome'; first: boolean; settings?: Settings; achievements?: Achievement[] } // to one player as they arrive: first visit or not, and their saved settings (server Storage)
  | { kind: 'lost' }
  | { kind: 'reset' }
export type HitTarget = 'core' | 'star' | { tendril: number }
export type RunDeps = {
  now(): number; rnd(): number; send(to: string[] | 'all', ev: RunEvent): void; log(m: string): void
  /** a player earned an achievement this run (once a run each; the server keeps them: achievements.ts) */
  achieve?(a: string, id: Achievement): void
  /** a run was won: how long it took, and who was aboard (the leaderboards) */
  won?(r: { seconds: number; crew: string[] }): void
}

/** heardAt: when the server last heard this pilot's position (or gave it a fresh start: launch out, relaunch). */
type Fighter = FighterView & { swapAsk: { by: string; at: number } | null; slingAt: number; dealt: number; took: number; dodged: number; fast: number; vel: Vec3; crashed: boolean; rollingUntil: number; coronaAt: number; arcAt: number; rolledAt: number; struggleAt: number; heardAt: number }

export function createRun(deps: RunDeps) {
  const fresh = (id: number): Fighter => ({
    id, pilot: '', copilot: '', hull: HULL, swapAsk: null, slingAt: 0, dealt: 0, took: 0, dodged: 0, fast: 0, state: 'hangar', downAt: 0, held: false, pose: null, launchAt: 0,
    vel: { x: 0, y: 0, z: 0 }, crashed: false, rollingUntil: 0, coronaAt: 0, arcAt: 0, rolledAt: -1e12, struggleAt: -1e12, heardAt: 0
  })
  let fighters: Fighter[] = []
  let boss: Boss = newBoss(1)
  let view: RunView
  let cutUntil = 0 // a rift kamikaze's cutscene: the fight is held till then
  let lastTick = deps.now()
  const hits = new Map<string, number[]>()
  const joined = new Set<string>()
  let dodges = 0
  // what happened this run, logged as one line when it ends: the numbers playtest tuning works from
  const newStats = () => ({
    shots: {} as Record<string, number>, grabs: 0, struggles: 0, freed: { struggled: 0, shot: 0, timeout: 0, gone: 0, reeled: 0 },
    downs: 0, hurt: { flare: 0, corona: 0, held: 0, star: 0, heat: 0, arc: 0 }, dodges: 0, rammed: 0
  })
  let stats = newStats()
  // achievements (shared/achievements.ts): each once a run per player; the server keeps them for good
  const awarded = new Set<string>()
  const award = (a: string, id: Achievement) => {
    if (!a || awarded.has(`${a}:${id}`)) return
    awarded.add(`${a}:${id}`)
    deps.achieve?.(a, id)
  }
  const crewOf = (f: Fighter) => [f.pilot, f.copilot].filter((x) => !!x)
  function summary(outcome: 'won' | 'lost' | 'abandoned') {
    const r1 = (x: number) => Math.round(x * 10) / 10
    deps.log('summary ' + JSON.stringify({
      outcome, crew: view.crewCount,
      seconds: view.startedAt ? Math.round((deps.now() - view.startedAt) / 1000) : 0,
      hpLeft: Math.round((boss.hp / boss.maxHp) * 100) / 100, phase: boss.phase, sparesLeft: view.reserve,
      ...stats, hurt: { flare: r1(stats.hurt.flare), corona: r1(stats.hurt.corona), held: r1(stats.hurt.held), star: r1(stats.hurt.star), heat: r1(stats.hurt.heat), arc: r1(stats.hurt.arc) }
    }))
  }

  function reset(announce: boolean) {
    fighters = Array.from({ length: FIGHTERS }, (_, i) => fresh(i))
    boss = newBoss(1)
    view = { phase: 'waiting', phaseAt: deps.now(), countdownEnds: 0, reserve: 0, startedAt: 0, endedAt: 0, crewCount: 0 }
    hits.clear()
    joined.clear()
    stats = newStats()
    awarded.clear()
    cutUntil = 0
    if (announce) deps.send('all', { kind: 'reset' })
  }
  reset(false)

  const crewed = () => fighters.filter((f) => f.pilot)
  const seatOf = (a: string) => fighters.find((f) => f.pilot === a || f.copilot === a)
  /** The people aboard fighters out of the hangar: what the star's health scales with (copilots count, as the spec's
   *  "scales with the crew" meant; counted by fighters, a gunner halved the fight). */
  const peopleOut = () => crewed().filter((f) => f.state !== 'hangar').flatMap(crewOf).length
  const setPhase = (phase: RunPhase) => (view = { ...view, phase, phaseAt: deps.now() })
  const inPlay = (f: Fighter) => f.state === 'flying'

  function emit(events: BossEvent[]) {
    for (const e of events) {
      if (e.kind === 'hurt') continue
      if (e.kind === 'dodged') {
        const f = fighters[e.fighterId]
        if (f && ++f.dodged >= DODGES_FOR) award(f.pilot, 'untouchable')
        continue
      }
      if (e.kind === 'grab') stats.grabs++
      if (e.kind === 'release') stats.freed[e.how]++
      if (e.kind === 'release' && e.how === 'struggled') award(fighters[e.fighterId]?.pilot ?? '', 'escape')
      deps.send('all', e)
      if (e.kind === 'dead' && view.phase === 'fighting') {
        view = { ...view, endedAt: deps.now() }
        setPhase('won')
        deps.send('all', { kind: 'won' })
        deps.log('won')
        summary('won')
        // the win's achievements, and its place on the leaderboards
        const crew = crewed()
        const players = crew.flatMap(crewOf)
        for (const f of crew)
          for (const a of crewOf(f)) {
            award(a, 'victory')
            if (f.took === 0) award(a, 'untouched')
            if (players.length === 1) award(a, 'lone')
          }
        deps.won?.({ seconds: view.startedAt ? (deps.now() - view.startedAt) / 1000 : 0, crew: players })
      }
    }
    const held = new Set(boss.grabs.map((g) => g.fighterId))
    for (const f of fighters) f.held = held.has(f.id)
  }

  function launch() {
    const ids = crewed().map((f) => f.id)
    for (const f of crewed()) Object.assign(f, { state: 'launching', launchAt: deps.now(), hull: HULL })
    for (const f of crewed()) for (const a of crewOf(f)) joined.add(a)
    boss = newBoss(crewed().flatMap(crewOf).length)
    view = { ...view, reserve: RESERVE_BASE + ids.length, crewCount: ids.length }
    setPhase('launching')
    deps.send('all', { kind: 'launch', fighters: ids })
    deps.log(`launch ${ids.join(',')}`)
  }

  /** Take a out of their seat; a copilot left without a pilot moves up. */
  function unseat(a: string) {
    const f = seatOf(a)
    if (!f) return
    if (f.copilot === a) f.copilot = ''
    else {
      // the copilot takes the stick: their own pose count starts afresh
      f.pilot = f.copilot
      f.copilot = ''
      f.pose = null
      f.vel = { x: 0, y: 0, z: 0 }
    }
    if (!f.pilot) Object.assign(f, fresh(f.id))
  }

  function afterLeaving() {
    if (crewed().length) {
      view = { ...view, crewCount: crewed().length }
      return
    }
    if (view.phase === 'countdown') {
      setPhase('waiting')
      view = { ...view, countdownEnds: 0 }
    } else if (view.phase === 'launching' || view.phase === 'fighting') {
      summary('abandoned')
      reset(true)
    }
  }

  function lose() {
    for (const g of boss.grabs) deps.send('all', { kind: 'release', fighterId: g.fighterId, how: 'gone' })
    boss = { ...boss, grabs: [], windups: [], open: false }
    for (const f of fighters) {
      f.held = false
      if (f.state === 'down') f.state = 'out'
    }
    view = { ...view, endedAt: deps.now() }
    setPhase('lost')
    deps.send('all', { kind: 'lost' })
    deps.log('lost')
    summary('lost')
  }

  return {
    board(a: string, id: number, seat: Seat): boolean {
      const f = fighters[id]
      if (!f || view.phase === 'launching' || view.phase === 'won' || view.phase === 'lost') return false
      if ((seat === 'pilot' ? f.pilot : f.copilot) === a) return true
      if (seat === 'pilot' && (f.pilot || f.state !== 'hangar')) return false
      if (seat === 'copilot' && (f.copilot || !f.pilot || f.pilot === a)) return false
      unseat(a)
      if (seat === 'copilot' && !f.pilot) return false // its pilot was the one who moved
      if (seat === 'pilot') f.pilot = a
      else f.copilot = a
      if (view.phase === 'waiting') {
        setPhase('countdown')
        view = { ...view, countdownEnds: deps.now() + COUNTDOWN_S * 1000 }
      }
      // a latecomer gunner on a fighter that's out: the star grows to match, once per person per run
      if (view.phase === 'fighting' && seat === 'copilot' && f.state !== 'hangar' && !joined.has(a)) {
        joined.add(a)
        boss = addCrew(boss, peopleOut())
      }
      if (view.phase === 'fighting' && seat === 'pilot') {
        // a latecomer takes a fighter still in the hangar: it launches alone (the star grows once it's out)
        Object.assign(f, { state: 'launching', launchAt: deps.now(), hull: HULL })
        deps.send('all', { kind: 'launch', fighters: [id] })
      }
      view = { ...view, crewCount: crewed().length }
      if (view.phase === 'countdown' && fighters.every((x) => x.pilot && x.copilot)) launch()
      return true
    },

    /** A fighter's crew swap seats in flight (playtest: "a button to swap pilot and copilot"): one asks, and once the
     *  other asks too within SWAP_MS, the copilot flies and the pilot takes the turret. */
    swap(a: string) {
      const f = seatOf(a)
      if (!f || !f.pilot || !f.copilot || !inPlay(f) || view.phase !== 'fighting') return
      const now = deps.now()
      const ask = f.swapAsk
      if (ask && ask.by !== a && now - ask.at <= SWAP_MS) {
        f.swapAsk = null
        ;[f.pilot, f.copilot] = [f.copilot, f.pilot]
        // the new pilot's own pose count starts afresh, as when a copilot takes the stick (unseat)
        f.pose = null
        f.vel = { x: 0, y: 0, z: 0 }
        f.slingAt = 0
        f.fast = 0
        deps.send('all', { kind: 'swapped', fighterId: f.id })
        deps.log(`swapped ${f.id}`)
        return
      }
      f.swapAsk = { by: a, at: now }
      deps.send('all', { kind: 'swapAsk', fighterId: f.id, by: f.pilot === a ? 'pilot' : 'copilot' })
    },

    leave(a: string) {
      if (!seatOf(a)) return
      unseat(a)
      afterLeaving()
    },

    pose(a: string, p: Pose) {
      if (![p.x, p.y, p.z, p.yaw, p.pitch, p.bank, p.seq, p.t].every(Number.isFinite)) return
      const f = fighters.find((x) => x.pilot === a)
      if (!f || !inPlay(f)) return
      const prev = f.pose
      if (prev && p.seq > prev.seq && p.seq < prev.seq + 1000 && p.t > prev.t)
        f.vel = scale(sub(p, prev), 1000 / (p.t - prev.t))
      else if (prev && p.seq <= prev.seq) return
      else f.vel = { x: 0, y: 0, z: 0 }
      // which thrusters it's firing goes on to wingmates as sent, if it's sane (jets.ts: 9 bits)
      // the slingshot: past your own boost, near the star, for two reports running (only gravity gets you there)
      const surface = Math.hypot(p.x - ARENA.center.x, p.y - ARENA.center.y, p.z - ARENA.center.z) - ARENA.starR * 1.05
      f.fast = len(f.vel) >= slingshotSpeed(f.id) && surface < SLINGSHOT_NEAR ? f.fast + 1 : 0
      // ...and back out again: it counts once you're clear of the star, alive (a kamikaze dive earned it too)
      if (f.fast >= SLINGSHOT_REPORTS) f.slingAt = deps.now()
      if (f.slingAt && surface >= SLINGSHOT_NEAR) {
        if (deps.now() - f.slingAt <= SLINGSHOT_OUT_MS) award(a, 'slingshot')
        f.slingAt = 0
      }
      const jets = Number.isInteger(p.jets) && p.jets! >= 0 && p.jets! < 512 ? p.jets : 0
      f.pose = { ...p, jets }
      f.heardAt = deps.now()
    },

    rolled(a: string) {
      const f = fighters.find((x) => x.pilot === a)
      if (!f || !inPlay(f)) return
      const now = deps.now()
      if (f.held) {
        // struggles: at most ten a second
        if (now - f.struggleAt < 100) return
        f.struggleAt = now
        stats.struggles++
        const r = hitTendril(boss, f.id, 'struggle')
        boss = r.boss
        emit(r.events)
        return
      }
      // a dodge: only as often as a real roll can happen
      if (now - f.rolledAt < ROLL_COOLDOWN * 900) return
      f.rolledAt = now
      dodges++
      stats.dodges++
      f.rollingUntil = now + ROLL_DODGE_MS
    },

    hit(a: string, target: HitTarget, from: Vec3) {
      const f = seatOf(a)
      if (!f || !inPlay(f) || view.phase !== 'fighting' || deps.now() < cutUntil) return
      // the pilot a tendril holds can't shoot it loose: struggle, or a wingmate (your own gunner too) shoots you free
      // (playtest: "seems like i can shoot out my own tendril ... make it so i have to struggle or get a wingmate")
      if (typeof target !== 'string' && target.tendril === f.id && f.pilot === a) return
      // range is judged from where the server last saw this fighter, not where the shot says it came from
      const at = f.pose ? { x: f.pose.x, y: f.pose.y, z: f.pose.z } : from
      if (dist(at, ARENA.center) > HIT_RANGE) return
      const now = deps.now()
      const mine = (hits.get(a) ?? []).filter((t) => now - t < 1000)
      if (mine.length >= MAX_HITS_PER_S) return
      mine.push(now)
      hits.set(a, mine)
      stats.shots[a] = (stats.shots[a] ?? 0) + 1
      const r = typeof target === 'string' ? hitBoss(boss, target, now) : hitTendril(boss, target.tendril, 'gun')
      // your first shot of the run, into the open rift (the user's rule: with the star needing three shots to wake,
      // a wingmate wakes it and your first shot goes in); or a wingmate shot free of a tendril
      if (target === 'core' && stats.shots[a] === 1 && r.events.some((e) => e.kind === 'hurt' && e.core)) award(a, 'bullseye')
      if (typeof target !== 'string' && target.tendril !== f.id && r.events.some((e) => e.kind === 'release')) award(a, 'wingmate')
      // the damage it does: its threat, which the star's aggro follows (boss.ts pickTargets, openCore)
      for (const e of r.events) if (e.kind === 'hurt') f.dealt += e.amount
      boss = r.boss
      emit(r.events)
    },

    hurt(a: string, amount: number, cause: 'flare' | 'corona' | 'star' | 'arc', at?: Vec3) {
      if (!Number.isFinite(amount)) return
      const f = seatOf(a)
      if (!f || !inPlay(f) || view.phase !== 'fighting') return
      // the fight is held while everyone watches a rift kamikaze
      if (cause !== 'star' && deps.now() < cutUntil) return
      // asleep, its corona is dark and harmless: it only burns once it's awake
      if (cause === 'corona' && boss.dormant) return
      const now = deps.now()
      // flying into the star itself: gone, whatever your hull (playtest)
      if (cause === 'star') {
        if (f.crashed) return // the pilot keeps saying so until it's down; once is enough
        stats.hurt.star += f.hull
        f.took += f.hull
        f.hull = 0
        f.crashed = true
        f.slingAt = 0
        // a kamikaze: `amount` is the speed it hit at, held to what this server saw it fly (no faking a full-speed ram)
        const speed = Math.min(Math.max(0, amount), VMAX, len(f.vel) * 1.25 + 10)
        const ram = ramDamage(speed)
        if (ram >= KAMIKAZE_RAM) award(a, 'kamikaze')
        // into the open rift: a big share of the star, and everyone watches (a cutscene, the fight held meanwhile)
        // where it hit: the impact point it reports, if it's near where it was last seen (a report is 100 ms of
        // flying, 12 m at top speed); otherwise that last-seen place
        const rift = add(ARENA.center, scale(boss.riftDir, ARENA.starR))
        const seen = f.pose ? { x: f.pose.x, y: f.pose.y, z: f.pose.z } : null
        const hitAt = at && [at.x, at.y, at.z].every(Number.isFinite) && seen && dist(at, seen) <= 40 ? at : seen
        deps.log(`crash ${f.id}: ${speed.toFixed(0)} m/s, ram ${ram.toFixed(1)}, rift ${boss.open ? (hitAt ? `${dist(hitAt, rift).toFixed(0)} m off` : '?') : 'shut'}`)
        if (ram > 0 && boss.open && !boss.dormant && hitAt && dist(hitAt, rift) <= ARENA.starR * RIFT_RAM_R) {
          const dmg = boss.maxHp * RIFT_RAM_FRAC * Math.max(0.5, ram / RAM_DMG)
          f.dealt += dmg
          stats.rammed += dmg
          const r = hitBoss(boss, 'core', now, dmg)
          boss = r.boss
          emit(r.events)
          if (!boss.dead) {
            const rl = reel(boss, now, RIFT_CUT_MS)
            boss = rl.boss
            emit(rl.events)
            cutUntil = now + RIFT_CUT_MS
            deps.send('all', { kind: 'riftRam', fighterId: f.id, at: { x: hitAt.x, y: hitAt.y, z: hitAt.z }, ms: RIFT_CUT_MS })
          }
          return
        }
        if (ram > 0) {
          f.dealt += ram
          stats.rammed += ram
          const r = hitBoss(boss, 'star', now, ram)
          boss = r.boss
          emit(r.events)
        }
        return
      }
      let dmg = Math.max(0, amount)
      if (cause === 'arc') {
        // a plasma arc (drawn by each client, so checked here as far as it can be): only once the canopy has cracked
        // (phase 2 on), only near enough the star for an arc to reach you, and at most ARC_DPS however often reported
        if (boss.dormant || boss.phase < 2 || !f.pose || dist(f.pose, ARENA.center) > ARENA.starR * 1.05 + 60) return
        // a report covers the quarter second before it (pilot.ts sends one every 250 ms inside an arc)
        dmg = Math.min(dmg, (ARC_DPS * Math.min(250, now - f.arcAt)) / 1000)
        f.arcAt = now
      } else if (cause === 'flare') dmg = Math.min(dmg, FLARE_DMG)
      else {
        // the corona burns at most CORONA_DPS, however often it's reported
        dmg = Math.min(dmg, (CORONA_DPS * Math.min(500, now - f.coronaAt)) / 1000)
        f.coronaAt = now
      }
      dmg *= fighterTraits(f.id).armor // the outer fighters' tougher hulls
      if (dmg > 0) f.took += dmg
      stats.hurt[cause] += Math.min(dmg, f.hull)
      f.hull = Math.max(0, f.hull - dmg)
    },

    tick() {
      const now = deps.now()
      const dt = Math.max(0, (now - lastTick) / 1000)
      lastTick = now
      const ph = view.phase
      if (ph === 'countdown' && now >= view.countdownEnds) launch()
      else if (ph === 'launching' && now - view.phaseAt >= LAUNCH_S * 1000) {
        for (const f of fighters) if (f.state === 'launching') Object.assign(f, { state: 'flying', heardAt: now })
        view = { ...view, startedAt: now }
        setPhase('fighting')
      } else if (ph === 'fighting') {
        for (const f of fighters) {
          if (f.state === 'launching' && now - f.launchAt >= (LAUNCH_S / 2) * 1000) {
            f.state = 'flying'
            f.heardAt = now
            // a latecomer is out: the star grows to match and the carrier finds one more spare, once per person per run
            if (!joined.has(f.pilot)) {
              joined.add(f.pilot)
              boss = addCrew(boss, peopleOut())
              view = { ...view, reserve: view.reserve + 1 }
            }
          }
          // the star's heat, pouring out as its canopy breaks open (shared/heat.ts)
          if (f.state === 'flying' && f.pose && !boss.dormant) {
            const burn = heatDps(dist(f.pose, ARENA.center), brokenOf(boss.hp / boss.maxHp)) * dt * fighterTraits(f.id).armor
            if (burn > 0) {
              f.took += burn
              stats.hurt.heat += Math.min(burn, f.hull)
              f.hull = Math.max(0, f.hull - burn)
            }
          }
          if (f.state === 'flying' && f.held) {
            const squeeze = HELD_DPS * dt * fighterTraits(f.id).armor
            f.took += squeeze
            stats.hurt.held += Math.min(squeeze, f.hull)
            f.hull = Math.max(0, f.hull - squeeze)
          }
          if (f.state === 'flying' && f.hull <= 0) {
            const at = f.pose ? { x: f.pose.x, y: f.pose.y, z: f.pose.z } : undefined
            const star = f.crashed
            Object.assign(f, { state: 'down', downAt: now, pose: null, crashed: false, slingAt: 0 })
            stats.downs++
            deps.send('all', star ? { kind: 'down', fighterId: f.id, star, at } : { kind: 'down', fighterId: f.id, at })
          } else if (f.state === 'down' && now - f.downAt >= RELAUNCH_S * 1000) {
            if (view.reserve > 0) {
              view = { ...view, reserve: view.reserve - 1 }
              Object.assign(f, { state: 'flying', hull: HULL, heardAt: now })
              deps.send('all', { kind: 'relaunch', fighterId: f.id })
            } else f.state = 'out'
          }
        }
        // a pilot gone quiet (closed the explorer without the server hearing they left) is taken out of their seat:
        // a ghost would hold the fighter forever and, counted as alive, keep the run from ever being lost
        const quiet = fighters.filter((f) => f.state === 'flying' && f.pilot && now - f.heardAt > QUIET_MS).map((f) => f.pilot)
        for (const a of quiet) {
          deps.log(`quiet ${a}: unseated`)
          unseat(a)
        }
        if (quiet.length) {
          afterLeaving()
          if (view.phase !== 'fighting') return
        }
        const targets: Target[] = fighters
          .filter((f) => f.state === 'flying' && f.pose)
          .map((f) => ({ id: f.id, pos: { x: f.pose!.x, y: f.pose!.y, z: f.pose!.z }, vel: f.vel, rolling: now < f.rollingUntil, alive: true, threat: f.dealt }))
        const r = stepBoss(boss, now, targets, deps.rnd)
        boss = r.boss
        emit(r.events)
        if (view.phase === 'fighting') {
          const c = crewed()
          const alive = c.some((f) => f.state === 'flying' || f.state === 'launching')
          const pending = c.some((f) => f.state === 'down') && view.reserve > 0
          if (c.length && !alive && !pending) lose()
        }
      } else if ((ph === 'won' || ph === 'lost') && now - view.endedAt >= END_S * 1000) reset(true)
    },

    runView: (): RunView => ({ ...view, crewCount: crewed().length }),
    fighterViews: (): FighterView[] =>
      fighters.map(({ id, pilot, copilot, hull, state, downAt, launchAt, held, pose }) => ({ id, pilot, copilot, hull, state, downAt, launchAt, held, pose })),
    bossView: (): BossView => ({
      hp: boss.hp,
      maxHp: boss.maxHp,
      phase: boss.phase,
      open: boss.open,
      faceId: boss.faceId,
      riftDir: boss.riftDir,
      inhale: deps.now() < boss.inhaleUntil,
      windups: boss.windups.map((w) => ({ attack: w.attack, targetId: w.targetId, aim: w.aim, ms: w.ms, at: w.at })),
      grabs: boss.grabs.map((g) => g.fighterId),
      dormant: boss.dormant,
      stirs: boss.stirs,
      shafts: boss.shafts.map((x) => ({ ...x }))
    }),

    // ---- for tests and the DEBUG build: force a state the dice would take a while to reach
    debugGrab(id: number) {
      boss = { ...boss, grabs: [...boss.grabs.filter((g) => g.fighterId !== id), { fighterId: id, tendrilHp: 12, since: deps.now() }] }
      emit([{ kind: 'grab', fighterId: id }])
    },
    debugRolls: () => dodges,
    /** Knock the star down to `frac` of its health through real core hits, so its roars and shafts happen too. */
    debugHp(frac: number) {
      let guard = 0
      while (boss.hp / boss.maxHp > frac && !boss.dead && guard++ < 100000) {
        const r = hitBoss({ ...boss, open: true }, 'core', deps.now())
        boss = { ...r.boss, open: boss.open }
        emit(r.events.filter((e) => e.kind !== 'dead'))
      }
    },
    debugDodged(id: number) {
      emit([{ kind: 'dodged', fighterId: id }])
    },
    debugOpen() {
      boss = { ...boss, open: true, openUntil: deps.now() + 3000, windups: [] }
    },
    debugKill() {
      boss = { ...boss, open: true }
      const r = hitBoss({ ...boss, hp: 0.01 }, 'core', deps.now())
      boss = r.boss
      emit(r.events)
    }
  }
}
export type Run = ReturnType<typeof createRun>
