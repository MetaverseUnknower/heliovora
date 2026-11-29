// The records wall (playtest: "can we add the records to an actual wall of leaderboards and let the player view their
// own records from there instead of the 2d ui?", "put the records on the back", "make those leaderboards a little nicer
// looking and better organized"): on the hangar's back wall, centred behind where you arrive, under a RECORDS title.
// - FASTEST VICTORIES and MOST VICTORIES: a header band, then ten ruled rows in columns (rank, time or pilot, crew or
//   count), the top three in gold, silver and bronze. Everyone sees the same.
// - YOUR RECORDS (each player sees their own): three tiles (victories, best time, achievements), then the nine
//   achievements as a 3 × 3 grid of tiles, the ones you have glowing, each with how to earn it.
// Laid out on a fixed grid of rows, not lines of text, so everything lines up. The explorer draws TextShape fontSize 10
// as about a metre-tall line (TextMeshPro in world units), so sizes here are a tenth of a metre each.
// Fed by records.ts; redrawn when anything on it changes, the language included.
import { engine, Entity, Material, MaterialTransparencyMode, MeshRenderer, TextAlignMode, TextShape, Transform } from '@dcl/sdk/ecs'
import { Color3, Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { ACHIEVEMENTS } from '../shared/achievements'
import { HANGAR } from '../shared/formation'
import { Key } from '../shared/i18n'
import { BOARD_SIZE, fitTo, mss } from '../shared/leaderboard'
import { carrierRoot } from './carrier'
import { hudState } from './hudState'
import { t } from './lang'

// along the back wall's inside face (z = HANGAR.z0), facing into the hangar (+z): `u` runs left to right as you face
// it (toward -x) across the 20 m of boards; `off` is how far out from the wall
const MIDX = (HANGAR.x0 + HANGAR.x1) / 2
const at = (u: number, y: number, off: number) => Vector3.create(MIDX + 10 - u, y, HANGAR.z0 + off)
const FACE = Quaternion.fromEulerDegrees(0, 180, 0)
const Y0 = 1.2
const Y1 = 9.2 // tall enough for the achievement tiles' badges
const HEAD = 0.8 // a board's header band
const ROW = 0.56

const GOLD = Color4.create(1, 0.8, 0.35, 1)
const CYAN = Color4.create(0.35, 0.95, 1, 1)
const WHITE = Color4.create(0.9, 0.95, 1, 1)
const DIM = Color4.create(0.4, 0.45, 0.52, 1)
const PODIUM = [GOLD, Color4.create(0.82, 0.87, 0.94, 1), Color4.create(0.88, 0.56, 0.3, 1)]

function slab(u0: number, u1: number, y0: number, y1: number, off: number, c: Color4, glow = 0): Entity {
  const e = engine.addEntity()
  Transform.create(e, { parent: carrierRoot(), position: at((u0 + u1) / 2, (y0 + y1) / 2, off), scale: Vector3.create(u1 - u0, y1 - y0, 0.02) })
  MeshRenderer.setBox(e)
  paint(e, c, glow)
  return e
}
function paint(e: Entity, c: Color4, glow: number) {
  Material.setPbrMaterial(e, { albedoColor: c, emissiveColor: Color3.create(c.r, c.g, c.b), emissiveIntensity: glow, roughness: 0.85, metallic: 0.1 })
}
function text(u: number, y: number, size: number, color: Color4, align: TextAlignMode, wrap?: number): Entity {
  const e = engine.addEntity()
  Transform.create(e, { parent: carrierRoot(), position: at(u, y, 0.2), rotation: FACE })
  TextShape.create(e, {
    text: '', fontSize: size, textColor: color, textAlign: align, outlineWidth: 0.05, outlineColor: Color3.Black(),
    ...(wrap ? { textWrapping: true, width: wrap, height: 2 } : {})
  })
  return e
}
const L = TextAlignMode.TAM_MIDDLE_LEFT
const R = TextAlignMode.TAM_MIDDLE_RIGHT
const M = TextAlignMode.TAM_MIDDLE_CENTER

/** A board: its frame, a header band in `accent`, its title; rows below it ruled in alternating shades. */
function frame(u0: number, u1: number, accent: Color4, rows: boolean) {
  slab(u0 - 0.08, u1 + 0.08, Y0 - 0.08, Y1 + 0.08, 0.08, accent, 0.9) // the glowing edge
  slab(u0, u1, Y0, Y1, 0.11, Color4.create(0.025, 0.04, 0.06, 1), 0.6)
  slab(u0, u1, Y1 - HEAD, Y1, 0.13, Color4.create(accent.r * 0.35, accent.g * 0.35, accent.b * 0.35, 1), 0.8)
  if (rows)
    // every second row shaded, centred on its row (playtest frame: centred on the line between two rows, they cut
    // through the names)
    for (let i = 1; i < BOARD_SIZE; i += 2) {
      const y = Y1 - HEAD - 0.15 - (i + 0.5) * ROW
      slab(u0 + 0.1, u1 - 0.1, y - ROW / 2, y + ROW / 2, 0.13, Color4.create(0.05, 0.08, 0.11, 1), 0.6)
    }
  return text((u0 + u1) / 2, Y1 - HEAD / 2, 4.2, accent, M)
}
const rowY = (i: number) => Y1 - HEAD - 0.15 - (i + 0.5) * ROW

export function setupRecordsWall() {
  const F = { u0: 0, u1: 7 }
  const W = { u0: 7.5, u1: 12.5 }
  const Y = { u0: 13, u1: 20 }

  // the title, a gold rule under it
  const title = text(10, Y1 + 1.15, 9, GOLD, M)
  slab(6, 14, Y1 + 0.42, Y1 + 0.5, 0.1, GOLD, 1.5)

  // the fastest victories: rank, time, crew
  const fHead = frame(F.u0, F.u1, GOLD, true)
  const fRows = Array.from({ length: BOARD_SIZE }, (_, i) => ({
    rank: text(F.u0 + 0.35, rowY(i), 3.4, i < 3 ? PODIUM[i] : DIM, L),
    time: text(F.u0 + 1.0, rowY(i), 3.4, i < 3 ? PODIUM[i] : WHITE, L),
    crew: text(F.u0 + 2.25, rowY(i), 2.8, WHITE, L)
  }))
  const fNone = text((F.u0 + F.u1) / 2, rowY(4), 3, DIM, M)

  // the most victories: rank, pilot, count
  const wHead = frame(W.u0, W.u1, GOLD, true)
  const wRows = Array.from({ length: BOARD_SIZE }, (_, i) => ({
    rank: text(W.u0 + 0.35, rowY(i), 3.4, i < 3 ? PODIUM[i] : DIM, L),
    name: text(W.u0 + 1.0, rowY(i), 3, i < 3 ? PODIUM[i] : WHITE, L),
    n: text(W.u1 - 0.35, rowY(i), 3.4, i < 3 ? PODIUM[i] : WHITE, R)
  }))
  const wNone = text((W.u0 + W.u1) / 2, rowY(4), 3, DIM, M)

  // yours: three stat tiles, then the achievements three by three
  const yHead = frame(Y.u0, Y.u1, CYAN, false)
  const gap = 0.15
  const tw = (Y.u1 - Y.u0 - 4 * gap) / 3
  const tu = (k: number) => Y.u0 + gap + k * (tw + gap)
  const statTop = Y1 - HEAD - gap
  const statH = 1.35
  const stats = [0, 1, 2].map((k) => {
    slab(tu(k), tu(k) + tw, statTop - statH, statTop, 0.13, Color4.create(0.04, 0.09, 0.12, 1), 0.7)
    return { value: text(tu(k) + tw / 2, statTop - 0.5, 6, CYAN, M), label: text(tu(k) + tw / 2, statTop - 1.08, 2.2, WHITE, M) }
  })
  const achTop = statTop - statH - gap
  const ah = (achTop - (Y0 + gap) - 2 * gap) / 3
  const tiles = ACHIEVEMENTS.map((id, i) => {
    const u = tu(i % 3)
    const top = achTop - Math.floor(i / 3) * (ah + gap)
    const edge = slab(u - 0.03, u + tw + 0.03, top - ah - 0.03, top + 0.03, 0.125, DIM, 0)
    const face = slab(u, u + tw, top - ah, top, 0.135, Color4.create(0.035, 0.05, 0.07, 1), 0.6)
    // its badge (tools/badges.py) at the top: the earned one or its grey silhouette
    const badge = engine.addEntity()
    Transform.create(badge, { parent: carrierRoot(), position: at(u + tw / 2, top - 0.44, 0.15), rotation: FACE, scale: Vector3.create(0.68, 0.68, 1) })
    MeshRenderer.setPlane(badge)
    return {
      id, edge, face, badge,
      name: text(u + tw / 2, top - 0.98, 2.2, DIM, M, tw - 0.15),
      desc: text(u + tw / 2, top - 1.45, 1.55, DIM, M, tw - 0.2)
    }
  })

  let shown = ''
  let acc = 1
  engine.addSystem((dt) => {
    acc += dt
    if (acc < 0.5) return
    acc = 0
    const h = hudState
    const key = JSON.stringify([h.lang, h.records, h.mine, h.achievements])
    if (key === shown) return
    shown = key
    const set = (e: Entity, s: string) => { TextShape.getMutable(e).text = s }
    set(title, t('records'))
    set(fHead, t('fastestTitle'))
    set(wHead, t('winsTitle'))
    set(yHead, t('yourRecords'))
    fRows.forEach((r, i) => {
      const e = h.records.fastest[i]
      set(r.rank, e ? `${i + 1}` : '')
      set(r.time, e ? mss(e.s) : '')
      set(r.crew, e ? fitTo(e.crew.join(', '), 27) : '')
    })
    set(fNone, h.records.fastest.length ? '' : t('noneYet'))
    wRows.forEach((r, i) => {
      const e = h.records.wins[i]
      set(r.rank, e ? `${i + 1}` : '')
      set(r.name, e ? fitTo(e.name, 17) : '')
      set(r.n, e ? `${e.n}` : '')
    })
    set(wNone, h.records.wins.length ? '' : t('noneYet'))
    // the stat tiles' labels are the keys' words without their value ("VICTORIES: {n}" → "VICTORIES")
    const bare = (s: string) => s.replace(/[:：]\s*$/, '').trim()
    const values = [`${h.mine.wins}`, h.mine.best ? mss(h.mine.best) : '—', `${h.achievements.length}/${ACHIEVEMENTS.length}`]
    const labels = [bare(t('yourWins', { n: '' })), bare(t('yourBest', { t: '' })), t('achTitle')]
    stats.forEach((s, k) => {
      set(s.value, values[k])
      set(s.label, labels[k])
    })
    for (const tile of tiles) {
      const got = h.achievements.includes(tile.id)
      set(tile.name, t(`a_${tile.id}` as Key))
      set(tile.desc, t(`d_${tile.id}` as Key))
      TextShape.getMutable(tile.name).textColor = got ? CYAN : DIM
      TextShape.getMutable(tile.desc).textColor = got ? WHITE : DIM
      paint(tile.edge, got ? CYAN : Color4.create(0.12, 0.15, 0.18, 1), got ? 1.4 : 0)
      paint(tile.face, got ? Color4.create(0.03, 0.12, 0.15, 1) : Color4.create(0.035, 0.05, 0.07, 1), 0.6)
      const tex = Material.Texture.Common({ src: `assets/images/badges/${tile.id}${got ? '' : '-locked'}.png` })
      Material.setPbrMaterial(tile.badge, {
        texture: tex, emissiveTexture: tex, emissiveColor: Color3.White(), emissiveIntensity: got ? 1 : 0.5, roughness: 1,
        transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND, castShadows: false
      })
    }
  })
}
