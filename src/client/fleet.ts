// Everyone else's fighters: each pilot's reported pose, smoothed, drawn with its running lights and name. A copilot
// rides one of these, so the copilot code reads its smoothed pose from here too.
import { engine, TextShape, Transform, Billboard, BillboardMode, Entity } from '@dcl/sdk/ecs'
import { Color4, Vector3 } from '@dcl/sdk/math'
import { createSmoother as smoother, Pose, Smoother } from '../shared/smooth'
import { ARENA } from '../shared/arena'

const createSmoother = (ms: number) => smoother(ms, { min: 0, max: ARENA.sceneMax, top: ARENA.ceilY + 5 })
import { fighterViews, mySeat } from './me'
import { setDrawn } from './positions'
import { view } from './dark'
import { FighterModel, makeFighter, placeFighter, setJets, TINTS } from './rig'
import { unpackJets } from '../shared/jets'
import { getPlayer } from '@dcl/sdk/players'

type Mate = { model: FighterModel; smooth: Smoother; lastSeq: number; label: Entity; pose: Pose | null; pilot: string }
const mates = new Map<number, Mate>()

/** The smoothed pose of fighter `id` as drawn this frame (null if it isn't flying or is mine). */
export const fleetPose = (id: number): Pose | null => mates.get(id)?.pose ?? null
export const fleetModel = (id: number): FighterModel | null => mates.get(id)?.model ?? null

function nameOf(address: string): string {
  const p = getPlayer({ userId: address })
  return p?.name || address.slice(0, 6)
}

export function setupFleet() {
  engine.addSystem(() => {
    const now = Date.now()
    const seat = mySeat()
    for (const f of fighterViews()) {
      if (!f) continue
      let m = mates.get(f.id)
      // my own fighter is drawn by the pilot code when I fly it
      const mine = seat?.seat === 'pilot' && seat.fighterId === f.id
      if (mine || f.state !== 'flying' || !f.pose) {
        if (m) {
          // forget its old track: a relaunch or a new pilot starts a fresh one
          m.smooth = createSmoother(140)
          m.lastSeq = -1
          placeFighter(m.model, null)
          Transform.getMutable(m.label).scale = Vector3.Zero()
          m.pose = null
          if (!mine) setDrawn(f.id, null)
        }
        continue
      }
      if (!m) {
        const label = engine.addEntity()
        Transform.create(label, {})
        Billboard.create(label, { billboardMode: BillboardMode.BM_ALL })
        TextShape.create(label, { text: '', fontSize: 3, textColor: Color4.create(TINTS[f.id].r, TINTS[f.id].g, TINTS[f.id].b, 1) })
        m = { model: makeFighter(f.id), smooth: createSmoother(140), lastSeq: -1, label, pose: null, pilot: f.pilot }
        mates.set(f.id, m)
      }
      if (m.pilot !== f.pilot) {
        m.pilot = f.pilot
        m.smooth = createSmoother(140)
        m.lastSeq = -1
      }
      if (f.pose.seq !== m.lastSeq) {
        m.lastSeq = f.pose.seq
        m.smooth.push(f.pose, now)
      }
      const p = m.smooth.at(now)
      m.pose = p
      placeFighter(m.model, p)
      if (p) setJets(m.model, unpackJets(p.jets ?? 0), 1 / 30) // a wingmate's thrusters, as they fire them
      setDrawn(f.id, p)
      if (p) {
        const lt = Transform.getMutable(m.label)
        // readable across the arena: life-size up close, growing with distance (playtest: "names showing who is who")
        const cam = view.cam
        const k = cam ? Math.max(1, Math.hypot(p.x - cam.x, p.y - cam.y, p.z - cam.z) / 45) : 1
        lt.position = Vector3.create(p.x, p.y + 3 + 1.5 * k, p.z)
        // no name tag on the fighter I'm riding in: it would sit right in front of the turret camera
        lt.scale = seat?.fighterId === f.id ? Vector3.Zero() : Vector3.create(k, k, k)
        const text = f.copilot ? `${nameOf(f.pilot)} + ${nameOf(f.copilot)}` : nameOf(f.pilot)
        if (TextShape.get(m.label).text !== text) TextShape.getMutable(m.label).text = text
      }
    }
  })
}
