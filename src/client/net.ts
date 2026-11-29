import { Settings } from '../shared/settings'
// The client's only line to the fight: send intents, hear events. Normally both go through the server; with LOCAL_RUN
// the run lives right here (single player) and the same calls reach it directly.
import { engine } from '@dcl/sdk/ecs'
import { LOCAL_RUN } from '../config'
import { room } from '../messages'
import { createPublisher } from '../publish'
import { createRun, HitTarget, RunEvent, Seat } from '../shared/run'
import { Pose } from '../shared/smooth'
import { Vec3 } from '../shared/vec'
import { decodeEvent } from '../shared/wire'
import { myAddress } from './me'

export type Intent =
  | { kind: 'board'; fighter: number; seat: Seat }
  | { kind: 'leave'; why: 1 | 2 | 3 }
  | { kind: 'swap' }
  | { kind: 'hello' }
  | { kind: 'settings'; settings: Settings } // 1 stepped off your pad, 2 held Ctrl, 3 the RETURN button (logged by the server)
  | { kind: 'pose'; pose: Pose }
  | { kind: 'rolled' }
  | { kind: 'hit'; target: HitTarget; from: Vec3 }
  | { kind: 'hurt'; amount: number; cause: 'flare' | 'corona' | 'star' | 'arc'; at?: Vec3 }

type Listener = (e: RunEvent) => void
const listeners: Listener[] = []
export const onEvent = (cb: Listener) => listeners.push(cb)
const emit = (e: RunEvent) => listeners.forEach((cb) => cb(e))

let sendIntent: (i: Intent) => void = () => {}
export const send = (i: Intent) => sendIntent(i)

export function setupNet() {
  if (!LOCAL_RUN) {
    room.onMessage('ev', (d) => {
      const e = decodeEvent(d.json)
      if (e) emit(e)
    })
    sendIntent = (i) => {
      if (i.kind === 'board') void room.send('board', { fighter: i.fighter, seat: i.seat })
      else if (i.kind === 'leave') void room.send('leave', { v: i.why })
      else if (i.kind === 'swap') void room.send('swap', { v: 1 })
      else if (i.kind === 'hello') room.send('hello', { v: 1 }).catch(() => {}) // not connected yet: asked again shortly
      else if (i.kind === 'settings') void room.send('settings', i.settings)
      else if (i.kind === 'pose') void room.send('pose', { ...i.pose, jets: i.pose.jets ?? 0 })
      else if (i.kind === 'rolled') void room.send('rolled', { v: 1 })
      else if (i.kind === 'hit') {
        const t = i.target
        void room.send('hit', {
          target: typeof t === 'string' ? t : 'tendril', tendril: typeof t === 'string' ? -1 : t.tendril,
          fx: i.from.x, fy: i.from.y, fz: i.from.z
        })
      } else void room.send('hurt', { amount: i.amount, cause: i.cause, hasAt: !!i.at, ax: i.at?.x ?? 0, ay: i.at?.y ?? 0, az: i.at?.z ?? 0 })
    }
    return
  }
  // no server: the run for this visitor alone
  const run = createRun({ now: () => Date.now(), rnd: Math.random, send: (_, e) => emit(e), log: (m) => console.log('[hollow star local]', m) })
  const publish = createPublisher(false)
  sendIntent = (i) => {
    const a = myAddress()
    if (i.kind === 'board') run.board(a, i.fighter, i.seat)
    else if (i.kind === 'leave') run.leave(a)
    else if (i.kind === 'swap') run.swap(a)
    else if (i.kind === 'pose') run.pose(a, i.pose)
    else if (i.kind === 'rolled') run.rolled(a)
    else if (i.kind === 'hit') run.hit(a, i.target, i.from)
    else if (i.kind === 'hurt') run.hurt(a, i.amount, i.cause, i.at) // (settings: nothing to keep them in, offline)
  }
  let acc = 0
  engine.addSystem((dt) => {
    acc += dt
    if (acc < 0.1) return
    acc = 0
    run.tick()
    publish(run)
  })
}
