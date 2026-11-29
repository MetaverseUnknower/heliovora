// Plasma arcs looping out of the canopy's cracks as it breaks apart (shared/plasmaArcs.ts says how many, how big and
// how each rises and drains; tools/blender/plasma.py the loop). A pool of loops on the star: each surges up out of the
// canopy at a random spot, writhes, drains back down, and comes up somewhere else. Looks only.
import { engine, Entity, GltfContainer, Transform } from '@dcl/sdk/ecs'
import { Quaternion, Vector3 } from '@dcl/sdk/math'
import { ARENA } from '../shared/arena'
import { brokenOf } from '../shared/heat'
import { ARC_MAX, arcHeight, arcPath, arcSpan, arcTarget, inArc } from '../shared/plasmaArcs'
import { Vec3 } from '../shared/vec'

type Arc = { e: Entity; born: number; life: number; dir: Vector3; twist: number; r: number; seed: number }
const arcs: Arc[] = []
const C = ARENA.center

function randomDir(): Vector3 {
  const z = Math.random() * 2 - 1
  const a = Math.random() * Math.PI * 2
  const s = Math.sqrt(1 - z * z)
  return Vector3.create(s * Math.cos(a), z, s * Math.sin(a))
}

/** Each frame, from the star view: the boss's state, whether it's bursting (the killing blow), the canopy's scale. */
export function stepArcs(s: { dormant: boolean; phase: number; hpFrac: number; victory?: number; hidden: boolean; canopyScale: number }) {
  const now = Date.now() / 1000
  while (arcs.length < ARC_MAX) {
    const e = engine.addEntity()
    Transform.create(e, { position: Vector3.create(C.x, C.y, C.z), scale: Vector3.Zero() })
    GltfContainer.create(e, { src: 'assets/models/plasma_arc.glb' })
    arcs.push({ e, born: 0, life: 0, dir: Vector3.Up(), twist: 0, r: 0, seed: Math.random() * 100 })
  }
  // on the win (victory 1..0): all of them raging, then fewer and smaller until none
  const dying = s.victory !== undefined
  const want = s.hidden ? 0 : dying ? Math.round(ARC_MAX * s.victory!) : arcTarget({ ...s, dying: false })
  const broken = dying ? 1 : brokenOf(s.hpFrac)
  arcs.forEach((a, i) => {
    const age = now - a.born
    // a finished loop comes up again elsewhere, if this many should be up (staggered, so they don't rise in step)
    if (age >= a.life && i < want && Math.random() < (dying ? 0.5 : 0.04)) {
      a.born = now
      a.life = dying ? 1.8 + Math.random() * 1.2 : 3.5 + Math.random() * 3
      a.dir = randomDir()
      a.twist = Math.random() * 360
      a.r = Math.random()
    }
    const h = s.hidden ? 0 : arcHeight(now - a.born, a.life)
    const t = Transform.getMutable(a.e)
    if (h <= 0) {
      t.scale = Vector3.Zero()
      return
    }
    const span = arcSpan(broken, a.r) * (dying ? 0.6 + 0.8 * s.victory! : 1)
    // writhing: its height and lean flicker
    const w = 1 + 0.06 * Math.sin(now * 9 + a.seed) + 0.04 * Math.sin(now * 23 + a.seed * 3)
    const R = ARENA.starR * s.canopyScale
    t.position = Vector3.create(C.x + a.dir.x * R, C.y + a.dir.y * R, C.z + a.dir.z * R)
    t.rotation = Quaternion.multiply(
      Quaternion.fromToRotation(Vector3.Up(), a.dir),
      Quaternion.fromEulerDegrees(4 * Math.sin(now * 3 + a.seed), a.twist, 0)
    )
    t.scale = Vector3.create(span, span * h * w, span * (0.5 + 0.5 * h))
  })
}

const PATH = arcPath(24)
/** Whether `p` is inside one of the loops as drawn this frame (playtest: "make the arcs burn you if you fly through
 *  them"): each loop's centre line, placed, turned and scaled as it is now; a loop only just rising or nearly drained
 *  (under a third of its height) doesn't count. */
export function inAnArc(p: Vec3): boolean {
  for (const a of arcs) {
    const t = Transform.getOrNull(a.e)
    if (!t || t.scale.y <= 0 || t.scale.y < t.scale.x * 0.3) continue
    const span = t.scale.x
    if (Vector3.distance(t.position, Vector3.create(p.x, p.y, p.z)) > span * 1.2 + 6) continue
    const pts = PATH.map((q) => {
      const w = Vector3.rotate(Vector3.create(q.x * t.scale.x, q.y * t.scale.y, q.z * t.scale.z), t.rotation)
      return { x: t.position.x + w.x, y: t.position.y + w.y, z: t.position.z + w.z }
    })
    if (inArc(p, pts, span)) return true
  }
  return false
}
