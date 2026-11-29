// The records wall (playtest: "can we add the records to an actual wall of leaderboards and let the player view their
// own records from there instead of the 2d ui?"): three boards on the hangar's west wall, between the Species Showcase
// doorway and the bay. The fastest victories, the most victories (everyone sees the same), and YOUR RECORDS: your
// victories, your best time and every achievement with how to earn it, the ones you have lit (each player sees their
// own). Fed by records.ts; redrawn when anything on it changes, the language included.
import { engine, Entity, Material, MeshRenderer, TextAlignMode, TextShape, Transform } from '@dcl/sdk/ecs'
import { Color3, Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { ACHIEVEMENTS } from '../shared/achievements'
import { HANGAR } from '../shared/formation'
import { Key } from '../shared/i18n'
import { fastestLines, mss, winsLines } from '../shared/leaderboard'
import { carrierRoot } from './carrier'
import { hudState } from './hudState'
import { t } from './lang'

const X = HANGAR.x0 // the west wall's inside face
const FACE = Quaternion.fromEulerDegrees(0, -90, 0) // facing into the hangar (+x); text runs toward +z
const Y0 = 1.4
const Y1 = 7.4
const GOLD = Color4.create(1, 0.82, 0.4, 1)
const LIT = Color4.create(0.4, 1, 0.92, 1)
const WHITE = Color4.create(0.88, 0.95, 1, 1)
const DIM = Color4.create(0.42, 0.48, 0.54, 1)

function board(z0: number, z1: number) {
  // a dark board standing just off the wall, a glowing cyan edge behind it
  const edge = engine.addEntity()
  Transform.create(edge, { parent: carrierRoot(), position: Vector3.create(X + 0.08, (Y0 + Y1) / 2, (z0 + z1) / 2), scale: Vector3.create(0.04, Y1 - Y0 + 0.16, z1 - z0 + 0.16) })
  MeshRenderer.setBox(edge)
  Material.setPbrMaterial(edge, { albedoColor: Color4.create(0.1, 0.9, 1, 1), emissiveColor: Color3.create(0.1, 0.9, 1), emissiveIntensity: 1.2 })
  const b = engine.addEntity()
  Transform.create(b, { parent: carrierRoot(), position: Vector3.create(X + 0.12, (Y0 + Y1) / 2, (z0 + z1) / 2), scale: Vector3.create(0.06, Y1 - Y0, z1 - z0) })
  MeshRenderer.setBox(b)
  Material.setPbrMaterial(b, { albedoColor: Color4.create(0.02, 0.04, 0.06, 1), emissiveColor: Color3.create(0.02, 0.05, 0.08), emissiveIntensity: 1, roughness: 0.8 })
}
function text(z: number, y: number, size: number, color: Color4, align = TextAlignMode.TAM_TOP_LEFT): Entity {
  const e = engine.addEntity()
  Transform.create(e, { parent: carrierRoot(), position: Vector3.create(X + 0.2, y, z), rotation: FACE })
  TextShape.create(e, { text: '', fontSize: size, textColor: color, textAlign: align, outlineWidth: 0.06, outlineColor: Color3.Black() })
  return e
}

const ACH_LINE = 62 // characters across YOUR RECORDS (CJK count double)
const width = (w: string) => [...w].reduce((n, c) => n + (/[\u3000-\u9fff\uac00-\ud7af\uff00-\uffef]/.test(c) ? 2 : 1), 0)
/** Wraps at spaces (or anywhere, for scripts without them), continuation lines indented. */
function wrap(s: string, n: number): string[] {
  const out: string[] = []
  let cur = ''
  for (const tok of s.split(/(?<= )/)) {
    for (const ch of width(tok) > n ? [...tok] : [tok]) {
      if (cur && width(cur + ch) > n) {
        out.push(cur.trimEnd())
        cur = '    '
      }
      cur += ch
    }
  }
  if (cur.trim()) out.push(cur.trimEnd())
  return out
}

export function setupRecordsWall() {
  const F = { z0: 24.5, z1: 29.5 }
  const W = { z0: 30, z1: 35 }
  const M = { z0: 35.5, z1: 44.5 }
  for (const b of [F, W, M]) board(b.z0, b.z1)
  const top = Y1 - 0.3
  const title = text((F.z0 + M.z1) / 2, Y1 + 1.1, 5, GOLD, TextAlignMode.TAM_MIDDLE_CENTER)
  const fHead = text(F.z0 + 0.3, top, 2.2, GOLD)
  const fBody = text(F.z0 + 0.3, top - 0.6, 1.6, WHITE)
  const wHead = text(W.z0 + 0.3, top, 2.2, GOLD)
  const wBody = text(W.z0 + 0.3, top - 0.6, 1.6, WHITE)
  const mHead = text(M.z0 + 0.3, top, 2.2, GOLD)
  const mStats = text(M.z0 + 0.3, top - 0.6, 1.8, WHITE)
  // the achievements as two overlapping texts, same lines: earned ones in the lit one, the rest in the dim one (blank
  // lines where the other has its line), so each line keeps its own colour
  const mLit = text(M.z0 + 0.3, top - 1.9, 1.5, LIT)
  const mDim = text(M.z0 + 0.3, top - 1.9, 1.5, DIM)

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
    set(fBody, h.records.fastest.length ? fastestLines(h.records.fastest).join('\n') : t('noneYet'))
    set(wHead, t('winsTitle'))
    set(wBody, h.records.wins.length ? winsLines(h.records.wins).join('\n') : t('noneYet'))
    set(mHead, t('yourRecords'))
    set(mStats, [t('yourWins', { n: h.mine.wins }), t('yourBest', { t: h.mine.best ? mss(h.mine.best) : '—' }), `${t('achTitle')}  ${h.achievements.length}/${ACHIEVEMENTS.length}`].join('\n'))
    const lines = (id: (typeof ACHIEVEMENTS)[number]) => wrap(`${t(`a_${id}` as Key)} — ${t(`d_${id}` as Key)}`, ACH_LINE)
    // each achievement's lines in the one text, as many blank lines in the other
    set(mLit, ACHIEVEMENTS.flatMap((id) => lines(id).map((l) => (h.achievements.includes(id) ? l : ' '))).join('\n'))
    set(mDim, ACHIEVEMENTS.flatMap((id) => lines(id).map((l) => (h.achievements.includes(id) ? ' ' : l))).join('\n'))
  })
}
