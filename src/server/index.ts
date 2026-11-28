// The authoritative half: runs the fight, feeds it what clients report, publishes its state. Clients only ask.
import { engine } from '@dcl/sdk/ecs'
import { onLeaveScene } from '@dcl/sdk/players'
import { room } from '../messages'
import { DEBUG, DEBUG_BOSS_HP } from '../config'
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
    log
  })
  const publish = createPublisher(true)
  const who = (from: string) => normalizeAddress(from)

  room.onMessage('board', (d, ctx) => {
    if (!ctx) return
    const ok = run.board(who(ctx.from), d.fighter, d.seat === 'copilot' ? 'copilot' : ('pilot' as Seat))
    log(`board ${who(ctx.from)} ${d.fighter} ${d.seat} ${ok ? 'ok' : 'refused'}`)
  })
  room.onMessage('leave', (_, ctx) => ctx && run.leave(who(ctx.from)))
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
      log(`hurt ${d.cause} ${d.amount.toFixed(1)} at ${p ? Math.hypot(p.x - 256, p.y - ARENA.center.y, p.z - 256).toFixed(0) : '?'}`)
    }
    run.hurt(who(ctx.from), d.amount, d.cause === 'corona' ? 'corona' : 'flare')
  })
  onLeaveScene((userId) => run.leave(normalizeAddress(userId)))

  let acc = 0
  engine.addSystem((dt) => {
    acc += dt
    if (acc < TICK_S) return
    acc = 0
    run.tick()
    publish(run)
  })
  log('started')
}
