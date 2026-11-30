import { beforeEach, describe, expect, it } from 'vitest'
import { ARENA } from '../src/shared/arena'
import { ARC_DPS } from '../src/shared/tuning'
import { createRun, Run, RunEvent } from '../src/shared/run'
import { Pose } from '../src/shared/smooth'
import {
  BOSS_HP_PER_FIGHTER, COUNTDOWN_S, END_S, FLARE_DMG, HELD_DPS, HULL, LAUNCH_S, MAX_HITS_PER_S, RELAUNCH_S, RESERVE_BASE,
  RAM_DMG, VMAX, RIFT_RAM_FRAC, RIFT_CUT_MS, SWAP_MS,
} from '../src/shared/tuning'

const C = ARENA.center
let now = 0
let sent: { to: string[] | 'all'; ev: RunEvent }[] = []
let run: Run
const kinds = () => sent.map((s) => s.ev.kind)
const advance = (s: number) => {
  const end = now + s * 1000
  while (now < end) {
    now += 100
    run.tick()
  }
}
const f = (id: number) => run.fighterViews()[id]
const pose = (seq: number, o: Partial<Pose> = {}): Pose => ({ x: C.x + 60, y: C.y, z: C.z, yaw: 0, pitch: 0, bank: 0, seq, t: now, ...o })

beforeEach(() => {
  now = 0
  sent = []
  run = createRun({ now: () => now, rnd: () => 0.99, send: (to, ev) => sent.push({ to, ev }), log: () => {} })
})

/** board a, launch, and fly into the fight */
function solo(a = 'a', fighter = 0) {
  run.board(a, fighter, 'pilot')
  advance(COUNTDOWN_S + LAUNCH_S + 0.2)
  run.pose(a, pose(1))
}

describe('seats', () => {
  it('fills a free pilot seat, not a taken one', () => {
    expect(run.board('a', 0, 'pilot')).toBe(true)
    expect(run.board('b', 0, 'pilot')).toBe(false)
    expect(f(0).pilot).toBe('a')
  })
  it('opens a copilot seat only once the fighter has a pilot', () => {
    expect(run.board('b', 1, 'copilot')).toBe(false)
    run.board('a', 1, 'pilot')
    expect(run.board('b', 1, 'copilot')).toBe(true)
  })
  it('moves you when you board again', () => {
    run.board('a', 0, 'pilot')
    run.board('a', 2, 'pilot')
    expect(f(0).pilot).toBe('')
    expect(f(2).pilot).toBe('a')
  })
  it('starts a 30 s countdown on the first board', () => {
    run.board('a', 0, 'pilot')
    expect(run.runView().phase).toBe('countdown')
    expect(run.runView().countdownEnds).toBe(COUNTDOWN_S * 1000)
  })
  it('launches at once when all ten seats are full, not before', () => {
    for (let i = 0; i < 5; i++) {
      run.board(`p${i}`, i, 'pilot')
      if (i < 4) run.board(`c${i}`, i, 'copilot')
    }
    expect(run.runView().phase).toBe('countdown') // nine aboard: still counting down
    run.board('c4', 4, 'copilot')
    expect(run.runView().phase).toBe('launching')
  })
  it('gives a seat up on leaving', () => {
    run.board('a', 0, 'pilot')
    run.board('b', 1, 'pilot')
    run.leave('a')
    expect(f(0).pilot).toBe('')
  })
})

describe('launch', () => {
  it('launches the crewed fighters when the countdown ends, then fights', () => {
    run.board('a', 0, 'pilot')
    run.board('b', 2, 'pilot')
    advance(COUNTDOWN_S)
    expect(run.runView().phase).toBe('launching')
    expect(sent.find((s) => s.ev.kind === 'launch')!.ev).toEqual({ kind: 'launch', fighters: [0, 2] })
    advance(LAUNCH_S)
    expect(run.runView().phase).toBe('fighting')
    expect([f(0).state, f(1).state, f(2).state]).toEqual(['flying', 'hangar', 'flying'])
    expect(run.bossView().maxHp).toBe(BOSS_HP_PER_FIGHTER * 1.25) // a second person adds a quarter (boss.ts bossHpFor)
    expect(run.runView().reserve).toBe(RESERVE_BASE + 2)
  })
})

describe('joining late', () => {
  it('takes a free copilot seat on a flying fighter', () => {
    solo()
    expect(run.board('b', 0, 'copilot')).toBe(true)
  })
  it('launches a hangar fighter alone, and the star grows', () => {
    solo()
    const hp = run.bossView().hp
    expect(run.board('b', 1, 'pilot')).toBe(true)
    expect(f(1).state).toBe('launching')
    advance(LAUNCH_S / 2 + 0.1)
    expect(f(1).state).toBe('flying')
    expect(run.bossView().maxHp).toBe(BOSS_HP_PER_FIGHTER * 1.25) // a second person adds a quarter (boss.ts bossHpFor)
    expect(run.bossView().hp).toBeGreaterThan(hp)
  })
  it('refuses boarding while launching, won or lost — without restarting the countdown (Review Focus 4)', () => {
    run.board('a', 0, 'pilot')
    advance(COUNTDOWN_S)
    expect(run.board('b', 1, 'pilot')).toBe(false)
    expect(run.runView().phase).toBe('launching')
  })
})

describe('poses', () => {
  it('come from the pilot only', () => {
    solo()
    run.board('c', 0, 'copilot')
    run.pose('c', pose(5, { x: 1 }))
    run.pose('z', pose(6, { x: 2 }))
    expect(f(0).pose!.x).toBe(C.x + 60)
  })
})

describe('hull', () => {
  // on the centre fighter: the outer ones' tougher hulls (fighterTraits) are tested on their own
  it('burns while held, falls to down, and relaunches from the reserve', () => {
    solo('a', 2)
    const reserve = run.runView().reserve
    run.hurt('a', 999, 'flare')
    expect(f(2).hull).toBe(HULL - FLARE_DMG)
    for (let i = 1; i < Math.ceil(HULL / FLARE_DMG); i++) run.hurt('a', FLARE_DMG, 'flare')
    expect(f(2).hull).toBe(0)
    advance(0.1)
    expect(f(2).state).toBe('down')
    expect(kinds()).toContain('down')
    advance(RELAUNCH_S)
    expect(f(2).state).toBe('flying')
    expect(f(2).hull).toBe(HULL)
    expect(run.runView().reserve).toBe(reserve - 1)
    expect(kinds()).toContain('relaunch')
  })
  it('only hurts from the fighter’s own crew', () => {
    solo('a', 2)
    run.hurt('z', 10, 'flare')
    expect(f(2).hull).toBe(HULL)
  })
  it('loses hull while a tendril holds it', () => {
    solo('a', 2)
    // put it where the boss's tendril lands: rnd 0.99 gives an inhale, so grab it directly
    run.debugGrab(2)
    advance(1)
    expect(f(2).held).toBe(true)
    expect(f(2).hull).toBeCloseTo(HULL - HELD_DPS, 0)
  })
  it('is out when the reserve is empty, and the run is lost', () => {
    solo('a', 2)
    const n = run.runView().reserve
    for (let i = 0; i <= n; i++) {
      for (let k = 0; k < Math.ceil(HULL / FLARE_DMG); k++) run.hurt('a', FLARE_DMG, 'flare')
      advance(RELAUNCH_S + 0.2)
      run.pose('a', pose(1000 * (i + 2)))
    }
    expect(f(2).state).toBe('out')
    expect(run.runView().phase).toBe('lost')
    expect(kinds()).toContain('lost')
  })
})

describe('the end of a run', () => {
  it('wins when the star dies, then resets', () => {
    solo()
    run.debugOpen()
    for (let i = 0; i < BOSS_HP_PER_FIGHTER * 2; i++) {
      now += 130
      run.hit('a', 'core', { x: C.x + 60, y: C.y, z: C.z })
      if (run.runView().phase === 'won') break
      run.debugOpen()
    }
    expect(run.runView().phase).toBe('won')
    expect(kinds()).toContain('won')
    advance(END_S + 0.2)
    expect(run.runView().phase).toBe('waiting')
    expect(f(0).pilot).toBe('')
    expect(kinds()).toContain('reset')
  })
  it('releases every grab when the run ends (Review Focus 4)', () => {
    solo()
    run.debugGrab(0)
    advance(0.2)
    expect(f(0).held).toBe(true)
    run.debugKill()
    expect(run.runView().phase).toBe('won')
    expect(f(0).held).toBe(false)
  })
})

describe('hits', () => {
  it('count only from flying crew, in range, at most MAX_HITS_PER_S', () => {
    solo()
    run.debugOpen()
    const hp = run.bossView().hp
    run.hit('z', 'core', C)
    expect(run.bossView().hp).toBe(hp)
    for (let i = 0; i < 20; i++) run.hit('a', 'core', { x: C.x + 60, y: C.y, z: C.z })
    expect(hp - run.bossView().hp).toBeCloseTo(MAX_HITS_PER_S)
  })
  it('the held pilot can\'t shoot their own tendril loose (playtest: "make it so i have to struggle or get a wingmate to shoot it out")', () => {
    solo()
    run.debugGrab(0)
    for (let i = 0; i < 12; i++) {
      now += 200
      run.hit('a', { tendril: 0 }, { x: C.x + 60, y: C.y, z: C.z })
    }
    advance(0.1)
    expect(f(0).held).toBe(true)
  })
  it('free a held fighter: gun hits from anyone, rolls from the held pilot', () => {
    solo()
    run.board('c', 0, 'copilot')
    run.debugGrab(0)
    for (let i = 0; i < 6; i++) run.hit('c', { tendril: 0 }, { x: C.x + 60, y: C.y, z: C.z })
    advance(0.1)
    expect(f(0).held).toBe(false)
    run.debugGrab(0)
    for (let i = 0; i < 12; i++) {
      now += 100
      run.rolled('a')
    }
    advance(0.1)
    expect(f(0).held).toBe(false)
  })
})

describe('leaving mid-run (Review Focus 1)', () => {
  it('promotes the copilot when the pilot leaves', () => {
    solo()
    run.board('c', 0, 'copilot')
    run.leave('a')
    expect(f(0).pilot).toBe('c')
    expect(f(0).copilot).toBe('')
    expect(f(0).state).toBe('flying')
  })
  it('goes back to waiting with a fresh star when the last crew member leaves', () => {
    solo()
    run.debugOpen()
    run.hit('a', 'core', { x: C.x + 60, y: C.y, z: C.z })
    run.debugGrab(0)
    run.leave('a')
    expect(run.runView().phase).toBe('waiting')
    expect(run.bossView().hp).toBe(run.bossView().maxHp)
    expect(run.bossView().grabs).toEqual([])
    expect(kinds()).toContain('reset')
  })
})

describe('review fixes', () => {
  it('accepts a promoted copilot’s poses at once, however far the old pilot’s count had run (Critical 2)', () => {
    solo()
    run.board('c', 0, 'copilot')
    run.pose('a', pose(5000, { x: C.x + 60 }))
    run.leave('a')
    run.pose('c', pose(10, { x: C.x - 40 }))
    expect(f(0).pilot).toBe('c')
    expect(f(0).pose!.x).toBe(C.x - 40)
  })
  it('does not hand out spares or grow the star when someone toggles a pilot pad mid-fight (Important 3)', () => {
    solo()
    const reserve = run.runView().reserve
    const maxHp = run.bossView().maxHp
    for (let i = 0; i < 10; i++) {
      run.board('b', 1, 'pilot')
      run.leave('b')
    }
    expect(run.runView().reserve).toBe(reserve)
    expect(run.bossView().maxHp).toBe(maxHp)
  })
  it('grows the star and adds a spare once a latecomer actually flies, once per person per run', () => {
    solo()
    const reserve = run.runView().reserve
    run.board('b', 1, 'pilot')
    advance(LAUNCH_S / 2 + 0.2)
    expect(f(1).state).toBe('flying')
    expect(run.runView().reserve).toBe(reserve + 1)
    expect(run.bossView().maxHp).toBe(BOSS_HP_PER_FIGHTER * 1.25) // a second person adds a quarter (boss.ts bossHpFor)
  })
  it('ignores reports that are not finite numbers', () => {
    solo()
    run.hurt('a', NaN, 'flare')
    expect(f(0).hull).toBe(HULL)
    run.pose('a', pose(99, { x: NaN }))
    expect(Number.isFinite(f(0).pose!.x)).toBe(true)
  })
})

describe('the latecomer’s short launch', () => {
  it('shows when a fighter started launching', () => {
    solo()
    run.board('b', 1, 'pilot')
    expect(f(1).launchAt).toBe(now)
  })
})

describe('message trust', () => {
  it('judges hit range from where the server last saw the fighter, not where the shot claims to be from', () => {
    solo()
    run.pose('a', pose(2, { x: C.x + 450 })) // really far out (past HIT_RANGE)
    run.debugOpen()
    const hp = run.bossView().hp
    run.hit('a', 'core', { x: C.x + 10, y: C.y, z: C.z }) // claims to be close
    expect(run.bossView().hp).toBe(hp)
  })
  it('a tendril dodge needs a roll the fighter could really have made', () => {
    solo()
    const n = 50
    for (let i = 0; i < n; i++) run.rolled('a')
    // only the first counts as a dodge while not held; the rest are inside the roll's cooldown
    expect(run.debugRolls()).toBe(1)
  })
})

describe('the sleeping star', () => {
  it('does not burn a fighter that brushes its (invisible) corona before anyone wakes it', () => {
    solo()
    expect(run.bossView().dormant).toBe(true)
    now += 500
    run.hurt('a', 15, 'corona')
    expect(f(0).hull).toBe(HULL)
  })
})

describe('flying into the star (playtest: "if you fly directly into the star you should just perish immediately")', () => {
  it('destroys the fighter outright, whatever its hull, awake or asleep', () => {
    solo()
    now += 500
    run.hurt('a', 0, 'star')
    expect(f(0).hull).toBe(0)
    now += 100
    run.tick()
    expect(f(0).state).toBe('down')
  })
  it('tells everyone it went into the star, and where (playtest: "a dramatic explosion when a player hits the sun")', () => {
    solo()
    now += 500
    run.pose('a', { x: 100, y: 50, z: 200, yaw: 0, pitch: 0, bank: 0, seq: 1e6, t: now })
    const last = f(0).pose!
    run.hurt('a', 0, 'star')
    now += 100
    run.tick()
    const down = sent.map((x) => x.ev).find((e) => e.kind === 'down')
    // where the server last heard it was
    expect(down).toMatchObject({ kind: 'down', fighterId: 0, star: true, at: { x: last.x, y: last.y, z: last.z } })
    expect(last.x).toBe(100)
  })
  it('a fighter shot down the ordinary way is not a star crash', () => {
    solo()
    now += 500
    run.hurt('a', 1000, 'flare')
    run.hurt('a', 1000, 'flare')
    for (let k = 0; k < 40 && f(0).state !== 'down'; k++) {
      now += 500
      run.hurt('a', 1000, 'flare')
      run.tick()
    }
    const down = sent.map((x) => x.ev).find((e) => e.kind === 'down')
    expect(down && 'star' in down ? down.star : false).toBeFalsy()
    // but it still says where, so it breaks apart where it was (spec: "the fighter breaks apart")
    expect(down && 'at' in down ? down.at : undefined).toBeDefined()
  })
})

describe('the outer fighters take less damage (fighterTraits armor)', () => {
  it('a flare costs fighter 0 less than fighter 2', () => {
    const lost = (id: number) => {
      now = 0
      run = createRun({ now: () => now, rnd: () => 0.99, send: () => {}, log: () => {} })
      run.board('a', id, 'pilot')
      advance(COUNTDOWN_S + LAUNCH_S + 0.2)
      run.pose('a', pose(1))
      const h = f(id).hull
      run.hurt('a', FLARE_DMG, 'flare')
      return h - f(id).hull
    }
    expect(lost(2)).toBeCloseTo(FLARE_DMG)
    expect(lost(0)).toBeCloseTo(FLARE_DMG * 0.8)
  })
})

describe('plasma arcs burn (playtest: "make the arcs burn you if you fly through them")', () => {
  const nearStar = () => {
    const p0 = f(0).pose!
    run.pose('a', { ...p0, x: ARENA.center.x, y: ARENA.center.y, z: ARENA.center.z - (ARENA.starR * 1.05 + 15), seq: 2e6, t: now })
  }
  it('burns at most ARC_DPS a second, however often it is reported', () => {
    solo()
    run.debugHp(0.5) // cracked: phase 2
    now += 500
    nearStar()
    const h = f(0).hull
    for (let k = 0; k < 20; k++) { now += 50; run.hurt('a', 999, 'arc') } // a second of reports, each claiming a lot
    expect(h - f(0).hull).toBeGreaterThan(ARC_DPS * 0.5)
    // a second of contact, plus the quarter second the first report covers (and the star's own heat, a little)
    expect(h - f(0).hull).toBeLessThanOrEqual(ARC_DPS * 1.25 + 2)
  })
  it('not while the canopy holds (no arcs yet), nor far from the star', () => {
    solo()
    run.hit('a', 'star', ARENA.center) // awake, phase 1
    now += 500
    nearStar()
    const h = f(0).hull
    for (let k = 0; k < 4; k++) { now += 250; run.hurt('a', 5, 'arc') }
    expect(f(0).hull).toBe(h)
    run.debugHp(0.5)
    const p0 = f(0).pose!
    run.pose('a', { ...p0, x: ARENA.center.x, y: ARENA.center.y, z: ARENA.center.z - 200, seq: 3e6, t: now })
    for (let k = 0; k < 4; k++) { now += 250; run.hurt('a', 5, 'arc') }
    expect(f(0).hull).toBe(h)
  })
})

describe('the star\'s heat (playtest: "getting hurt if I\'m close to the sun depending on how much it\'s broken out")', () => {
  const near = () => {
    const p0 = f(0).pose!
    run.pose('a', { ...p0, x: ARENA.center.x, y: ARENA.center.y, z: ARENA.center.z - (ARENA.starR * 1.05 + 20), seq: 1e6, t: now })
  }
  it('a whole star (the canopy sealed) does not burn you, even close', () => {
    solo()
    run.hit('a', 'star', ARENA.center) // awake
    now += 500
    near()
    const h = f(0).hull
    for (let k = 0; k < 10; k++) { now += 100; run.tick() }
    expect(f(0).hull).toBe(h)
  })
  it('a broken one does, close to it', () => {
    solo()
    run.debugHp(0.3)
    now += 500
    near()
    const h = f(0).hull
    for (let k = 0; k < 10; k++) { now += 100; run.tick() }
    expect(f(0).hull).toBeLessThan(h - 2)
  })
})

describe('kamikaze (playtest: "make it so kamikaze attacks do have an effect on the star ... based on velocity")', () => {
  // a fighter flying straight in at `speed`, as the server hears it, then hitting the star
  const ram = (speed: number, claimed = speed) => {
    solo()
    now += 500
    const p0 = f(0).pose!
    run.pose('a', { ...p0, seq: 1e6, t: now })
    now += 100
    run.pose('a', { ...p0, x: p0.x + speed / 10, seq: 1e6 + 1, t: now })
    const before = run.bossView().hp
    run.hurt('a', claimed, 'star')
    return before - run.bossView().hp
  }
  it('a full-speed dive into it tears off RAM_DMG', () => {
    expect(ram(VMAX)).toBeCloseTo(RAM_DMG, 1)
  })
  it('a gentle bump does nothing to it', () => {
    expect(ram(20)).toBe(0)
  })
  it('the faster you hit, the more it hurts', () => {
    const mid = ram(80)
    expect(mid).toBeGreaterThan(0)
    expect(mid).toBeLessThan(RAM_DMG)
  })
  it('it can\'t be faked: a claimed speed is held to what the server saw you fly', () => {
    expect(ram(40, VMAX)).toBeLessThan(RAM_DMG / 2)
  })
})

describe('debugHp', () => {
  it('knocks the star down through real hits, roaring and opening shafts on the way', () => {
    solo()
    run.debugHp(0.3)
    const b = run.bossView()
    expect(b.hp / b.maxHp).toBeLessThanOrEqual(0.3)
    expect(b.phase).toBe(3)
    expect(b.shafts).toHaveLength(2)
    expect(kinds().filter((k) => k === 'roar').length).toBeGreaterThanOrEqual(2)
  })
})

describe('the run summary (one log line per run, for playtest tuning)', () => {
  let logs: string[] = []
  beforeEach(() => {
    logs = []
    run = createRun({ now: () => now, rnd: () => 0.99, send: (to, ev) => sent.push({ to, ev }), log: (m) => logs.push(m) })
  })
  const summary = () => {
    const l = logs.find((m) => m.startsWith('summary '))
    return l ? JSON.parse(l.slice('summary '.length)) : null
  }
  it('logs who did what when the star dies', () => {
    solo('a')
    run.hit('a', 'core', C) // asleep: wakes it, no damage
    run.debugOpen()
    run.hit('a', 'core', C)
    run.debugGrab(0)
    for (let i = 0; i < 3; i++) {
      now += 150
      run.rolled('a')
    }
    run.debugKill()
    const s = summary()
    expect(s.outcome).toBe('won')
    expect(s.crew).toBe(1)
    expect(s.shots.a).toBeGreaterThanOrEqual(2)
    expect(s.grabs).toBe(1)
    expect(s.struggles).toBe(3)
    expect(s.downs).toBe(0)
    expect(s.seconds).toBeGreaterThan(0)
    expect(s.hpLeft).toBe(0)
  })
  it('logs a lost run with its downs, and how much of the star was left', () => {
    solo('a')
    run.hit('a', 'core', C)
    advance(0.2)
    run.hurt('a', 999, 'flare') // capped, so take it in several
    for (let i = 0; i < 20 && f(0).state === 'flying'; i++) run.hurt('a', FLARE_DMG, 'flare')
    // (still reporting its position while it waits, or it would count as gone quiet)
    for (let w = 0; w < RELAUNCH_S * (RESERVE_BASE + 3) + 30; w++) {
      advance(1)
      run.pose('a', pose(500 + w))
    }
    for (let k = 0; k < 10 && run.runView().phase === 'fighting'; k++) {
      run.pose('a', pose(1000 * (k + 2)))
      for (let i = 0; i < 20 && f(0).state === 'flying'; i++) run.hurt('a', FLARE_DMG, 'flare')
      advance(RELAUNCH_S + 0.5)
    }
    const s = summary()
    expect(s.outcome).toBe('lost')
    expect(s.downs).toBeGreaterThanOrEqual(RESERVE_BASE + 1)
    expect(s.hpLeft).toBeGreaterThan(0.9)
    expect(s.hurt.flare).toBeGreaterThan(0)
  })
  it('logs an abandoned run when everyone leaves mid-fight', () => {
    solo('a')
    run.leave('a')
    expect(summary().outcome).toBe('abandoned')
  })
})

describe('gun reach (playtest: "way too far away from the star to actually hit it")', () => {
  it('counts a shot from 300 m out, not from 400 m', () => {
    solo('a')
    run.pose('a', pose(2, { x: C.x, y: C.y, z: C.z - 300 }))
    for (let k = 0; k < 3; k++) {
      now += 200
      run.hit('a', 'core', C) // asleep: three of these wake it, so they counted
    }
    expect(run.bossView().dormant).toBe(false)
    run.debugOpen()
    const hp = run.bossView().hp
    run.pose('a', pose(3, { x: C.x, y: C.y, z: C.z - 400, t: now + 1 }))
    run.hit('a', 'core', C)
    expect(run.bossView().hp).toBe(hp)
  })
})

describe('a pilot who has gone quiet (closed the explorer without the server hearing they left)', () => {
  it('is taken out of their seat after 30 s with no position, and a run left empty resets', () => {
    let logs: string[] = []
    run = createRun({ now: () => now, rnd: () => 0.99, send: (to, ev) => sent.push({ to, ev }), log: (m) => logs.push(m) })
    solo('a')
    for (let k = 0; k < 20; k++) {
      advance(1)
      run.pose('a', pose(10 + k)) // reporting: stays
    }
    expect(f(0).pilot).toBe('a')
    advance(29)
    expect(f(0).pilot).toBe('a') // 29 s quiet: still there
    advance(2)
    expect(f(0).pilot).toBe('') // 31 s: gone
    expect(run.runView().phase).toBe('waiting')
    expect(logs.some((m) => m.includes('"outcome":"abandoned"'))).toBe(true)
  })
  it('gives a fresh grace period after a relaunch (no position yet while it comes out of the bay)', () => {
    solo('a')
    for (let i = 0; i < 20 && f(0).hull > 0; i++) run.hurt('a', FLARE_DMG, 'flare')
    advance(0.2)
    expect(f(0).state).toBe('down')
    advance(RELAUNCH_S + 0.2)
    expect(f(0).state).toBe('flying')
    advance(20)
    expect(f(0).pilot).toBe('a')
  })
})

describe('a pose\'s thrusters (sent on to wingmates)', () => {
  it('keeps a valid jets value and turns junk into none', () => {
    solo('a')
    run.pose('a', pose(5, { jets: 257 }))
    expect(f(0).pose?.jets).toBe(257)
    run.pose('a', pose(6, { jets: 1e9 }))
    expect(f(0).pose?.jets).toBe(0)
    run.pose('a', pose(7, { jets: NaN }))
    expect(f(0).pose?.jets).toBe(0)
  })
})

describe('a kamikaze into the open rift (playtest: "a kamikaze hit in the rift takes out a substantial amount of damage and shows everyone a cutscene")', () => {
  // awake, the rift open on its -z side; a fighter diving in at `speed` from `side` (-1: into the rift, +1: the far side)
  const dive = (speed: number, side = -1, claimed?: { x: number; y: number; z: number }) => {
    solo()
    for (let k = 0; k < 3; k++) {
      now += 200
      run.hit('a', 'star', C) // three shots wake it
    }
    run.debugOpen()
    const R = ARENA.starR
    now += 100
    run.pose('a', pose(1e6, { x: C.x, y: C.y, z: C.z + side * (R + 1 + speed / 10) }))
    now += 100
    run.pose('a', pose(1e6 + 1, { x: C.x, y: C.y, z: C.z + side * (R + 1) }))
    sent = []
    const before = run.bossView().hp
    run.hurt('a', speed, 'star', claimed)
    return before - run.bossView().hp
  }
  it('tears off a big share of the star at full speed, far more than a ram anywhere else', () => {
    const into = dive(VMAX)
    expect(into).toBeCloseTo(run.bossView().maxHp * RIFT_RAM_FRAC, 0)
    expect(into).toBeGreaterThan(RAM_DMG * 1.5)
  })
  it('anywhere else is an ordinary ram', () => {
    expect(dive(VMAX, 1)).toBeCloseTo(RAM_DMG, 0)
    expect(kinds()).not.toContain('riftRam')
  })
  it('tells everyone, with who and where, and the star reels: the rift shuts and nothing is coming', () => {
    dive(VMAX)
    const e = sent.map((x) => x.ev).find((x) => x.kind === 'riftRam')
    expect(e).toMatchObject({ kind: 'riftRam', fighterId: 0, ms: RIFT_CUT_MS })
    expect(sent.find((x) => x.ev.kind === 'riftRam')!.to).toBe('all')
    expect(run.bossView().open).toBe(false)
    expect(run.bossView().windups).toHaveLength(0)
  })
  it('nothing hurts anyone while everyone watches it, and the fight picks up after', () => {
    run.board('b', 1, 'pilot')
    dive(VMAX)
    run.pose('b', pose(5, { x: C.x + 100 }))
    const hull = f(1).hull
    run.hurt('b', 1000, 'flare')
    expect(f(1).hull).toBe(hull)
    advance(RIFT_CUT_MS / 1000 + 0.2)
    run.hurt('b', 1000, 'flare')
    expect(f(1).hull).toBeLessThan(hull)
  })
  it('a slow drift into it is no kamikaze', () => {
    expect(dive(20)).toBe(0)
  })
  it('judges the rift by where it hit (the impact point it reports, near where it was last seen), not a report-old pose', () => {
    // last seen 14 m out and 25 m to the side of the rift's middle, still closing; it hits right in the middle
    solo()
    for (let k = 0; k < 3; k++) {
      now += 200
      run.hit('a', 'star', C)
    }
    run.debugOpen()
    const R = ARENA.starR
    now += 100
    run.pose('a', pose(1e6, { x: C.x + 37, y: C.y, z: C.z - R - 26 }))
    now += 100
    run.pose('a', pose(1e6 + 1, { x: C.x + 25, y: C.y, z: C.z - R - 14 }))
    sent = []
    run.hurt('a', VMAX, 'star', { x: C.x, y: C.y, z: C.z - R * 1.05 })
    expect(kinds()).toContain('riftRam')
  })
  it('ignores an impact point far from where it was last seen', () => {
    expect(dive(VMAX, 1, { x: C.x, y: C.y, z: C.z - ARENA.starR * 1.05 })).toBeCloseTo(RAM_DMG, 0) // on the far side, claiming the rift
  })
})

describe('swapping seats in flight (playtest: "can we add a button to swap pilot and copilot?")', () => {
  const crew = () => {
    run.board('p', 0, 'pilot')
    run.board('c', 0, 'copilot')
    advance(COUNTDOWN_S + LAUNCH_S + 0.2)
    run.pose('p', pose(5))
  }
  it('swaps once both have asked, and tells everyone', () => {
    crew()
    run.swap('p')
    expect(f(0).pilot).toBe('p') // one ask is only a request
    expect(sent.map((s) => s.ev)).toContainEqual({ kind: 'swapAsk', fighterId: 0, by: 'pilot' })
    now += 3000
    run.swap('c')
    expect(f(0).pilot).toBe('c')
    expect(f(0).copilot).toBe('p')
    expect(sent.map((s) => s.ev)).toContainEqual({ kind: 'swapped', fighterId: 0 })
  })
  it('a request runs out after SWAP_MS', () => {
    crew()
    run.swap('p')
    now += SWAP_MS + 100
    run.swap('c')
    expect(f(0).pilot).toBe('p') // that was a new request, not an answer
  })
  it('the new pilot starts its own pose count: the server takes its first report', () => {
    crew()
    run.swap('p')
    run.swap('c')
    now += 100
    run.pose('c', pose(1, { x: C.x + 77 }))
    expect(f(0).pose!.x).toBe(C.x + 77)
  })
  it('nothing to swap without a crewmate, or out of the fight', () => {
    run.board('p', 0, 'pilot')
    advance(COUNTDOWN_S + LAUNCH_S + 0.2)
    run.swap('p')
    expect(f(0).pilot).toBe('p')
    expect(sent.map((s) => s.ev.kind)).not.toContain('swapAsk')
  })
})

// The spec: "boss health scales with the crew, so a solo pilot wins in about the same time as a full squadron". It
// counted fighters, so a copilot (the game's two-seat crew) halved the fight (sim: 253 s solo, 137 s with a gunner).
// Now every person aboard counts, a second one adding half as a second fighter does.
describe('the star grows with the people aboard, copilots too', () => {
  it('a pilot and a copilot launch against one and a quarter stars, as two pilots do', () => {
    run.board('a', 0, 'pilot')
    run.board('b', 0, 'copilot')
    advance(COUNTDOWN_S + LAUNCH_S)
    expect(run.bossView().maxHp).toBe(BOSS_HP_PER_FIGHTER * 1.25)
    expect(run.runView().reserve).toBe(RESERVE_BASE + 1) // spares still one per fighter
  })
  it('a full fighter and a lone pilot: three people', () => {
    run.board('a', 0, 'pilot')
    run.board('b', 0, 'copilot')
    run.board('c', 1, 'pilot')
    advance(COUNTDOWN_S + LAUNCH_S)
    expect(run.bossView().maxHp).toBe(BOSS_HP_PER_FIGHTER * 1.5)
  })
  it('a latecomer copilot on a flying fighter grows it, once, keeping its share of health', () => {
    solo()
    const frac = run.bossView().hp / run.bossView().maxHp
    expect(run.board('b', 0, 'copilot')).toBe(true)
    expect(run.bossView().maxHp).toBe(BOSS_HP_PER_FIGHTER * 1.25)
    expect(run.bossView().hp / run.bossView().maxHp).toBeCloseTo(frac)
    run.board('b', 0, 'copilot') // asking again changes nothing
    expect(run.bossView().maxHp).toBe(BOSS_HP_PER_FIGHTER * 1.25)
  })
  it('a copilot who leaves and comes back counts once', () => {
    solo()
    run.board('b', 0, 'copilot')
    run.leave('b')
    run.board('b', 0, 'copilot')
    expect(run.bossView().maxHp).toBe(BOSS_HP_PER_FIGHTER * 1.25)
  })
})
