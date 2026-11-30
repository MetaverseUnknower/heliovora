// The authoritative half: runs the fight, feeds it what clients report, publishes its state. Clients only ask.
import { createKeeper } from '../shared/keeper'
import { engine } from '@dcl/sdk/ecs'
import { onEnterScene, onLeaveScene } from '@dcl/sdk/players'
import { Storage } from '@dcl/sdk/server'
import { fromSavedV1, sanitizeSettings, Settings } from '../shared/settings'
import { Achievement, ACHIEVEMENTS } from '../shared/achievements'
import { addFastest, addWins, Fastest, topWins, Wins, addMine, Mine } from '../shared/leaderboard'
import { LEAVE_GRACE_S, newGrace, noteEntered, noteLeft, takeDue } from '../shared/leaveGrace'
import { room } from '../messages'
import { DEBUG, DEBUG_BOSS_HP, DEBUG_FAKE_PILOT } from '../config'
import { ARENA } from '../shared/arena'
import { createPublisher } from '../publish'
import { createRun, HitTarget, RunEvent, Seat } from '../shared/run'
import { encodeEvent, normalizeAddress } from '../shared/wire'

const TICK_S = 0.1

export function startServer() {
  const log = (m: string) => console.log('[hollow star]', m)
  const run = createRun({
    now: () => Date.now(),
    rnd: Math.random,
    send: (to, ev: RunEvent) => {
      if (ev.kind !== 'flare') log(`→ ${to === 'all' ? 'all' : to.join(',')} ${ev.kind}`)
      void room.send('ev', { json: encodeEvent(ev) }, to === 'all' ? undefined : { to })
      if (ev.kind === 'wake' && DEBUG_BOSS_HP < 1) setTimeout(() => run.debugHp(DEBUG_BOSS_HP), 0)
    },
    log,
    // achievements and leaderboards (playtest: "add leaderboards and achievements"): kept in the server's Storage
    achieve: (a, id) => void keepAchievement(a, id),
    won: (r) => void keepWin(r)
  })
  const names = new Map<string, string>() // display names, as players arrive
  const nameOf = (a: string) => names.get(a) || `${a.slice(0, 6)}…${a.slice(-4)}`
  // one write at a time per player (shared/keeper.ts: several at once overwrote each other)
  const keep = createKeeper(
    async (a) => (await Storage.player.get<string[]>(a, 'achievements.v1')) ?? undefined,
    async (a, v) => { await Storage.player.set(a, 'achievements.v1', v) },
    (a, id) => {
      log(`achieved ${a} ${id}`)
      // to everyone: the one who earned it gets the full card, the rest a smaller one with their name
      room.send('ev', { json: encodeEvent({ kind: 'achieved', id: id as Achievement, a, who: nameOf(a) }) })
    }
  )
  async function keepAchievement(a: string, id: Achievement) {
    try {
      await keep(a, id)
    } catch (e) {
      log(`achievement not kept ${a} ${id}: ${String(e)}`)
    }
  }
  async function readRecords(): Promise<{ fastest: Fastest; wins: Wins }> {
    return {
      fastest: (await Storage.get<Fastest>('board.fastest.v1')) ?? [],
      wins: (await Storage.get<Wins>('board.wins.v1')) ?? {}
    }
  }
  async function keepWin(r: { seconds: number; crew: string[] }) {
    try {
      const b = await readRecords()
      const fastest = addFastest(b.fastest, { s: r.seconds, crew: r.crew.map(nameOf) })
      const wins = addWins(b.wins, r.crew.map((a) => ({ a, name: nameOf(a) })))
      await Storage.set('board.fastest.v1', fastest)
      await Storage.set('board.wins.v1', wins)
      room.send('ev', { json: encodeEvent({ kind: 'records', fastest, wins: topWins(wins) }) })
      // each of the crew's own record: their victories and their best time
      for (const a of r.crew) {
        const mine = addMine((await Storage.player.get<Mine>(a, 'mine.v1')) ?? undefined, r.seconds)
        await Storage.player.set(a, 'mine.v1', mine)
        room.send('ev', { json: encodeEvent({ kind: 'mine', ...mine }) }, { to: [a] })
      }
    } catch (e) {
      log(`leaderboards not kept: ${String(e)}`)
    }
  }
  const publish = createPublisher(true)
  const who = (from: string) => normalizeAddress(from)

  room.onMessage('board', (d, ctx) => {
    if (!ctx) return
    const ok = run.board(who(ctx.from), d.fighter, d.seat === 'copilot' ? 'copilot' : ('pilot' as Seat))
    log(`board ${who(ctx.from)} ${d.fighter} ${d.seat} ${ok ? 'ok' : 'refused'}`)
  })
  // why someone left is logged (playtest: "i got left behind by a mission again")
  const WHY = ['?', 'stepped off their pad', 'held Ctrl', 'pressed RETURN TO THE CARRIER']
  room.onMessage('swap', (_, ctx) => ctx && run.swap(who(ctx.from)))
  room.onMessage('leave', (d, ctx) => {
    if (!ctx) return
    log(`leave ${who(ctx.from)}: ${WHY[d.v] ?? d.v}`)
    run.leave(who(ctx.from))
  })
  room.onMessage('pose', (d, ctx) => ctx && run.pose(who(ctx.from), d))
  room.onMessage('rolled', (_, ctx) => ctx && run.rolled(who(ctx.from)))
  room.onMessage('hit', (d, ctx) => {
    if (!ctx) return
    const target: HitTarget = d.target === 'tendril' ? { tendril: d.tendril } : d.target === 'core' ? 'core' : 'star'
    run.hit(who(ctx.from), target, { x: d.fx, y: d.fy, z: d.fz })
  })
  room.onMessage('hurt', (d, ctx) => {
    if (!ctx) return
    if (DEBUG) {
      const f = run.fighterViews().find((x) => x.pilot === who(ctx.from))
      const p = f?.pose
      log(`hurt ${d.cause} ${d.amount.toFixed(1)} at ${p ? Math.hypot(p.x - ARENA.center.x, p.y - ARENA.center.y, p.z - ARENA.center.z).toFixed(0) : '?'}`)
    }
    const at = d.hasAt ? { x: d.ax, y: d.ay, z: d.az } : undefined
    run.hurt(who(ctx.from), d.amount, d.cause === 'corona' ? 'corona' : d.cause === 'star' ? 'star' : d.cause === 'arc' ? 'arc' : 'flare', at)
  })
  // leaving the scene only unseats you if you're still gone LEAVE_GRACE_S later: the launch's teleport into the parking
  // box read as leaving, and the run was abandoned 1.7 s after launch (shared/leaveGrace.ts)
  let grace = newGrace()
  onLeaveScene((userId) => {
    log(`left the scene ${normalizeAddress(userId)}`)
    grace = noteLeft(grace, normalizeAddress(userId), Date.now() / 1000)
  })
  // first visit or not (playtest: "make that play upon load after a language selection for anyone who is visiting for
  // their first time. If they've already been here, load them into the carrier"): remembered per wallet in the
  // server's Storage, told to them once per server session. If the store can't be read, they're treated as returning.
  // sent on arrival and whenever the client asks (shared/hello.ts): once per server session left anyone who came back
  // to a server still running with an empty records wall; first-visit is kept in Storage, so asking again never
  // replays the briefing. One read at a time per player.
  const welcoming = new Set<string>()
  const welcome = async (a: string) => {
    if (welcoming.has(a)) return
    welcoming.add(a)
    try {
      await welcomeNow(a)
    } finally {
      welcoming.delete(a)
    }
  }
  const welcomeNow = async (a: string) => {
    let first = false
    let settings: Settings | undefined
    let achievements: Achievement[] = []
    try {
      first = !(await Storage.player.get<boolean>(a, 'visited.v1'))
      if (first) await Storage.player.set(a, 'visited.v1', true)
      // settings.v2 since aim went to not inverted by default (Nov 30); an older save keeps its language and volumes
      const saved = await Storage.player.get(a, 'settings.v2')
      if (saved) settings = sanitizeSettings(saved)
      else {
        const old = await Storage.player.get(a, 'settings.v1')
        if (old) settings = fromSavedV1(old)
      }
      achievements = ((await Storage.player.get<Achievement[]>(a, 'achievements.v1')) ?? []).filter((x) => (ACHIEVEMENTS as readonly string[]).includes(x))
      const b = await readRecords()
      room.send('ev', { json: encodeEvent({ kind: 'records', fastest: b.fastest, wins: topWins(b.wins) }) }, { to: [a] })
      // their own record (victories before it was kept count from the board)
      const mine = (await Storage.player.get<Mine>(a, 'mine.v1')) ?? { wins: b.wins[a]?.n ?? 0, best: 0 }
      room.send('ev', { json: encodeEvent({ kind: 'mine', ...mine }) }, { to: [a] })
    } catch (e) {
      log(`storage unavailable for ${a}: ${String(e)}`)
      first = false
    }
    log(`welcome ${a}: ${first ? 'first visit' : 'returning'}${settings ? ` ${JSON.stringify(settings)}` : ''}`)
    room.send('ev', { json: encodeEvent({ kind: 'welcome', first, settings, achievements }) }, { to: [a] })
  }
  room.onMessage('hello', (_, ctx) => {
    if (ctx) void welcome(who(ctx.from))
  })
  // their settings, as they change them on the deck (sanitized; kept per wallet)
  room.onMessage('settings', (d, ctx) => {
    if (!ctx) return
    const s = sanitizeSettings(d)
    void Storage.player.set(who(ctx.from), 'settings.v2', s).catch((e) => log(`settings not saved: ${String(e)}`))
  })
  onEnterScene((p) => {
    const a = normalizeAddress(p.userId)
    if (p.name && !p.isGuest) names.set(a, p.name)
    if (grace[a] !== undefined) log(`back in the scene ${a}`)
    grace = noteEntered(grace, a)
    void welcome(a)
  })
  engine.addSystem(() => {
    const r = takeDue(grace, Date.now() / 1000)
    grace = r.state
    for (const id of r.due) {
      log(`leave ${id}: gone from the scene ${LEAVE_GRACE_S} s`)
      run.leave(id)
    }
  })

  // DEBUG_FAKE_PILOT: a pilot that isn't there, circling the star, for testing the copilot seat alone
  const fake = 'fake-pilot'
  let fakeSeq = 0
  const flyFake = () => {
    const rv = run.runView()
    const f0 = run.fighterViews()[0]
    if (rv.phase === 'waiting' && !f0.pilot) run.board(fake, 0, 'pilot')
    if (f0.pilot !== fake || f0.state !== 'flying') return
    const t = Date.now() / 1000
    const w = 25 / 130
    const a = t * w
    const C = ARENA.center
    const yaw = (Math.atan2(-Math.sin(a), Math.cos(a)) * 180) / Math.PI // the tangent, heading round anticlockwise seen from above
    run.pose(fake, { x: C.x + Math.cos(a) * 130, y: C.y + 10 * Math.sin(t * 0.3), z: C.z + Math.sin(a) * 130, yaw, pitch: 0, bank: -20, seq: ++fakeSeq, t: Date.now() })
  }

  let acc = 0
  engine.addSystem((dt) => {
    acc += dt
    if (acc < TICK_S) return
    acc = 0
    if (DEBUG_FAKE_PILOT) flyFake()
    run.tick()
    publish(run)
  })
  log('started')
}
