// What this client knows: who I am, and the synced run, fighters and star, read back into the shared view shapes.
import { engine } from '@dcl/sdk/ecs'
import { getPlayer } from '@dcl/sdk/players'
import { BossState, FighterState, RunState } from '../components'
import { BossView, FighterStateName, FighterView, RunPhase, RunView, Seat } from '../shared/run'
import { normalizeAddress } from '../shared/wire'
import { createClock } from '../shared/clock'

export function myAddress(): string {
  const p = getPlayer()
  return p ? normalizeAddress(p.userId) : 'local'
}

const clock = createClock()
let lastClock = -1

export function runView(): (RunView & { clock: number }) | null {
  for (const [, r] of engine.getEntitiesWith(RunState)) {
    if (r.clock !== lastClock) {
      lastClock = r.clock
      clock.sample(r.clock, Date.now())
    }
    return { ...r, phase: r.phase as RunPhase }
  }
  return null
}
/** The server's clock, as best we can tell (to within a tick or two). */
export const serverNow = () => Date.now() + clock.offset()

export function fighterViews(): FighterView[] {
  const out: FighterView[] = []
  for (const [, f] of engine.getEntitiesWith(FighterState))
    out[f.id] = {
      id: f.id, pilot: f.pilot, copilot: f.copilot, hull: f.hull, state: f.state as FighterStateName, downAt: f.downAt, launchAt: f.launchAt,
      held: f.held, pose: f.hasPose ? { x: f.x, y: f.y, z: f.z, yaw: f.yaw, pitch: f.pitch, bank: f.bank, seq: f.seq, t: f.t } : null
    }
  return out
}

export function bossView(): BossView | null {
  for (const [, b] of engine.getEntitiesWith(BossState))
    return {
      hp: b.hp, maxHp: b.maxHp, phase: b.phase, open: b.open, faceId: b.faceId, inhale: b.inhale,
      windups: b.windups.map((w) => ({ attack: w.attack, targetId: w.targetId, aim: { x: w.ax, y: w.ay, z: w.az }, ms: w.ms, at: w.at })),
      grabs: [...b.grabs],
      dormant: b.dormant,
      shafts: b.shafts.map((x) => ({ ...x }))
    }
  return null
}

export function mySeat(): { fighterId: number; seat: Seat } | null {
  const a = myAddress()
  for (const f of fighterViews()) {
    if (!f) continue
    if (f.pilot === a) return { fighterId: f.id, seat: 'pilot' }
    if (f.copilot === a) return { fighterId: f.id, seat: 'copilot' }
  }
  return null
}
