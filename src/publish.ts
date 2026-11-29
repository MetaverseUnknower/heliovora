// Writes the run's views into RunState, FighterState ×4 and BossState, only when they change. The server syncs them;
// the no-server fallback (LOCAL_RUN) keeps them local.
import { engine, Entity } from '@dcl/sdk/ecs'
import { syncEntity } from '@dcl/sdk/network'
import { BossState, FighterState, RunState } from './components'
import { Run } from './shared/run'

export function createPublisher(sync: boolean) {
  const runE = engine.addEntity()
  const bossE = engine.addEntity()
  const fighterE: Entity[] = []
  const last = { run: '', boss: '', f: [] as string[] }
  let first = true
  let clockAt = 0

  return function publish(run: Run) {
    const now = Date.now()
    const rv = run.runView()
    const rj = JSON.stringify(rv)
    if (rj !== last.run || now - clockAt > 1000) {
      RunState.createOrReplace(runE, { ...rv, clock: now })
      last.run = rj
      clockAt = now
    }
    const b = run.bossView()
    const bj = JSON.stringify(b)
    if (bj !== last.boss) {
      BossState.createOrReplace(bossE, {
        ...b,
        riftX: b.riftDir.x, riftY: b.riftDir.y, riftZ: b.riftDir.z,
        windups: b.windups.map((w) => ({ attack: w.attack, targetId: w.targetId, ax: w.aim.x, ay: w.aim.y, az: w.aim.z, ms: w.ms, at: w.at }))
      })
      last.boss = bj
    }
    run.fighterViews().forEach((f, i) => {
      if (!fighterE[i]) fighterE[i] = engine.addEntity()
      const j = JSON.stringify(f)
      if (j === last.f[i]) return
      last.f[i] = j
      const p = f.pose
      FighterState.createOrReplace(fighterE[i], {
        id: f.id, pilot: f.pilot, copilot: f.copilot, hull: f.hull, state: f.state, downAt: f.downAt, launchAt: f.launchAt, held: f.held,
        hasPose: !!p, x: p?.x ?? 0, y: p?.y ?? 0, z: p?.z ?? 0, yaw: p?.yaw ?? 0, pitch: p?.pitch ?? 0, bank: p?.bank ?? 0,
        seq: p?.seq ?? 0, t: p?.t ?? 0, jets: p?.jets ?? 0
      })
    })
    if (first && sync) {
      syncEntity(runE, [RunState.componentId])
      syncEntity(bossE, [BossState.componentId])
      fighterE.forEach((e) => syncEntity(e, [FighterState.componentId]))
    }
    first = false
  }
}
