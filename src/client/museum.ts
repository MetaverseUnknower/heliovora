// The Xenobotany Archive (shared/museum.ts has the layout, tools/blender/museum.py the room, tools/museum_art.py the
// art): Unknower's 40 Heliovora slides hung as glowing panels, chapter plaques, the outbreak map across the east wall,
// the documentary on the west wall (heard only inside), and specimens: a model enclosure turning round its star, a
// tendril in a tank, rift tissue and a captured flare in cases. It rides the carrier with the hangar.
import {
  Billboard, BillboardMode, engine, TextureWrapMode, Entity, GltfContainer, LightSource, Material, MaterialTransparencyMode, MeshRenderer, TextShape, Transform, VideoPlayer
} from '@dcl/sdk/ecs'
import { Color3, Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { documentaryFor } from '../shared/briefings'
import { MAP, MUSEUM, inMuseum, SCREEN, SHIFT, slidePlaces } from '../shared/museum'

const X = (x: number) => x + SHIFT
import { MUSEUM_SLIDES } from '../shared/museumSlides'
import { carrierRoot } from './carrier'
import { hudState } from './hudState'
import { t } from './lang'
import { Key, LANGS, tr } from '../shared/i18n'

const IMG = 'assets/images/museum/'

export function panel(parent: Entity, x: number, y: number, z: number, w: number, h: number, yaw: number, src: string, glow = 0.85) {
  // a dark frame, and the picture on it, lit from within so it reads in the dim hall
  const frame = engine.addEntity()
  Transform.create(frame, { parent, position: Vector3.create(x, y, z), rotation: Quaternion.fromEulerDegrees(0, yaw, 0), scale: Vector3.create(w + 0.24, h + 0.24, 0.06) })
  MeshRenderer.setBox(frame)
  Material.setPbrMaterial(frame, { albedoColor: Color4.create(0.08, 0.09, 0.1, 1), metallic: 0.6, roughness: 0.4 })
  const pic = engine.addEntity()
  const off = Vector3.rotate(Vector3.create(0, 0, -0.04), Quaternion.fromEulerDegrees(0, yaw, 0))
  Transform.create(pic, { parent, position: Vector3.create(x + off.x, y, z + off.z), rotation: Quaternion.fromEulerDegrees(0, yaw, 0), scale: Vector3.create(w, h, 1) })
  MeshRenderer.setPlane(pic)
  const tex = Material.Texture.Common({ src })
  Material.setPbrMaterial(pic, { texture: tex, emissiveTexture: tex, emissiveColor: Color3.White(), emissiveIntensity: glow, roughness: 1, castShadows: false })
  return pic
}

// labels in the player's language (nine): each keeps how to write itself, and is rewritten when the language changes
const live: { e: Entity; text: () => string }[] = []
let liveLang = ''
let liveSystem = false
function keepLive(e: Entity, text: () => string) {
  live.push({ e, text })
  if (liveSystem) return
  liveSystem = true
  engine.addSystem(() => {
    if (hudState.lang === liveLang) return
    liveLang = hudState.lang
    for (const l of live) TextShape.getMutable(l.e).text = l.text()
  })
}
/** A label whose words follow the player's language (`text` is called again whenever it changes). */
export function tlabel(parent: Entity, x: number, y: number, z: number, yaw: number, text: () => string, size: number, color?: Color4) {
  const e = label(parent, x, y, z, yaw, text(), size, color)
  keepLive(e, text)
  return e
}
/** How wide a line reads, in Latin characters (CJK ones are about twice as wide). */
const reads = (l: string) => [...l].reduce((n, c) => n + (/[\u3000-\u9fff\uac00-\ud7af\uff00-\uffef]/.test(c) ? 1.8 : 1), 0)

export function label(parent: Entity, x: number, y: number, z: number, yaw: number, text: string, size: number, color = Color4.create(0.4, 1, 0.92, 1)) {
  const e = engine.addEntity()
  // turned the same way as the panel it labels (turned 180° more, as first built, it read mirrored: playtest frames)
  Transform.create(e, { parent, position: Vector3.create(x, y, z), rotation: Quaternion.fromEulerDegrees(0, yaw, 0) })
  TextShape.create(e, { text, fontSize: size, textColor: color, outlineWidth: 0.08, outlineColor: Color3.Black() })
  return e
}

function glass(parent: Entity, x: number, y: number, z: number, sx: number, sy: number, sz: number) {
  const e = engine.addEntity()
  Transform.create(e, { parent, position: Vector3.create(x, y, z), scale: Vector3.create(sx, sy, sz) })
  MeshRenderer.setBox(e)
  Material.setPbrMaterial(e, {
    albedoColor: Color4.create(0.6, 0.95, 1, 0.12), emissiveColor: Color3.create(0.2, 0.6, 0.6), emissiveIntensity: 0.15,
    transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND, roughness: 0.05, metallic: 0.2, castShadows: false
  })
}

function model(parent: Entity, src: string, x: number, y: number, z: number, s: number, face = false) {
  const e = engine.addEntity()
  Transform.create(e, { parent, position: Vector3.create(x, y, z), scale: Vector3.create(s, s, s) })
  GltfContainer.create(e, { src: `assets/models/${src}.glb` })
  // a specimen made to be seen from one side (the eye's disc, the tendril, the flare) turns to whoever's looking
  // (playtest: "some of the specimens are only visible from one side")
  if (face) Billboard.create(e, { billboardMode: BillboardMode.BM_Y })
  return e
}

/** A specimen's plaque: a dark board with a cyan edge on a post just in front of its exhibit, tilted back toward you,
 *  its text on the board (playtest: over the plinth's glowing ring the label couldn't be read). `yaw` as a panel's
 *  (0 faces -z): the way you come at the specimen. Fixed, not a billboard. */
function tag(parent: Entity, x: number, y: number, z: number, yaw: number, key: Key, size: number) {
  const rot = Quaternion.fromEulerDegrees(0, yaw, 0)
  const face = Vector3.rotate(Vector3.create(0, 0, -1), rot) // toward the reader
  // sized for its longest translation, so switching language never spills off the plate
  const all = LANGS.map((l) => tr(l.code, key))
  const w = Math.max(1.2, Math.max(...all.flatMap((t) => t.split('\n').map(reads))) * size * 0.075 + 0.3)
  const h = Math.max(...all.map((t) => t.split('\n').length)) * size * 0.17 + 0.25
  const text = t(key)
  const post = engine.addEntity()
  Transform.create(post, { parent, position: Vector3.create(x, 0.45, z), scale: Vector3.create(0.08, 0.9, 0.08) })
  MeshRenderer.setBox(post)
  Material.setPbrMaterial(post, { albedoColor: Color4.create(0.12, 0.13, 0.15, 1), metallic: 0.7, roughness: 0.4 })
  const tilt = Quaternion.multiply(rot, Quaternion.fromEulerDegrees(35, 0, 0)) // top away from the reader, like a lectern
  const boardAt = Vector3.create(x, 0.9 + h * 0.35, z)
  const board = engine.addEntity()
  Transform.create(board, { parent, position: boardAt, rotation: tilt, scale: Vector3.create(w, h, 0.04) })
  MeshRenderer.setBox(board)
  Material.setPbrMaterial(board, { albedoColor: Color4.create(0.04, 0.05, 0.06, 1), metallic: 0.5, roughness: 0.5 })
  const edge = engine.addEntity()
  Transform.create(edge, { parent, position: boardAt, rotation: tilt, scale: Vector3.create(w + 0.06, h + 0.06, 0.02) })
  MeshRenderer.setBox(edge)
  Material.setPbrMaterial(edge, { albedoColor: Color4.create(0.3, 1, 0.92, 1), emissiveColor: Color3.create(0.3, 1, 0.92), emissiveIntensity: 1.2 })
  const te = engine.addEntity()
  const front = Vector3.rotate(Vector3.create(0, 0, -0.03), tilt)
  Transform.create(te, { parent, position: Vector3.add(boardAt, front), rotation: tilt })
  TextShape.create(te, { text, fontSize: size, textColor: Color4.create(0.88, 0.96, 1, 1), width: w - 0.2, textWrapping: false })
  keepLive(te, () => tr(hudState.lang, key))
  void face
}

export function setupMuseum() {
  const r = carrierRoot()
  const room = engine.addEntity()
  Transform.create(room, { parent: r, position: Vector3.create(SHIFT, 0, 0), rotation: Quaternion.fromEulerDegrees(0, 180, 0) })
  GltfContainer.create(room, { src: 'assets/models/museum.glb' })

  // the slides, and a plaque over each chapter's run
  const places = slidePlaces()
  for (const p of places) panel(r, p.x, p.y, p.z, p.w, p.h, p.yaw, IMG + MUSEUM_SLIDES[p.slide].file)
  for (let ch = 1; ch <= 8; ch++) {
    const run = places.filter((p) => MUSEUM_SLIDES[p.slide].chapter === ch)
    const mid = run.reduce((a, p) => ({ x: a.x + p.x / run.length, z: a.z + p.z / run.length }), { x: 0, z: 0 })
    const top = Math.max(...run.map((p) => p.y + p.h / 2))
    tlabel(r, mid.x, top + 0.55, mid.z, run[0].yaw, () => `${t('musChapter', { n: ch })}  ·  ${MUSEUM_SLIDES[run[0].slide].chapterTitle.toUpperCase()}`, 2.2)
  }

  // the outbreak map across the east wall
  // (yaw 0 faces -z, so 90 faces -x: back into the room from the east wall)
  // in three tiles (a World caps each texture at 1024 px: tools/museum_art.py), one frame round them; facing into the
  // room (yaw 90) a picture's left edge is toward +z, so the first tile hangs at that end
  for (const k of [0, 1, 2]) {
    const pic = engine.addEntity()
    const z = MAP.z + MAP.w / 3 - (k * MAP.w) / 3
    Transform.create(pic, { parent: r, position: Vector3.create(MAP.x - 0.04, MAP.y, z), rotation: Quaternion.fromEulerDegrees(0, 90, 0), scale: Vector3.create(MAP.w / 3, MAP.h, 1) })
    MeshRenderer.setPlane(pic)
    // clamped at its edges: repeating, each tile's edge blended with its far side, a seam where they meet
    const tex = Material.Texture.Common({ src: `${IMG}outbreak_${k}.jpg`, wrapMode: TextureWrapMode.TWM_CLAMP })
    Material.setPbrMaterial(pic, { texture: tex, emissiveTexture: tex, emissiveColor: Color3.White(), emissiveIntensity: 1, roughness: 1, castShadows: false })
  }
  // one frame round the three
  const mapFrame = engine.addEntity()
  Transform.create(mapFrame, { parent: r, position: Vector3.create(MAP.x, MAP.y, MAP.z), rotation: Quaternion.fromEulerDegrees(0, 90, 0), scale: Vector3.create(MAP.w + 0.24, MAP.h + 0.24, 0.06) })
  MeshRenderer.setBox(mapFrame)
  Material.setPbrMaterial(mapFrame, { albedoColor: Color4.create(0.08, 0.09, 0.1, 1), metallic: 0.6, roughness: 0.4 })

  // the documentary on the west wall: heard only in here (streamed: briefings.ts DOCUMENTARIES)
  const screen = panel(r, SCREEN.x, SCREEN.y, SCREEN.z, SCREEN.w, SCREEN.h, -90, IMG + 'slide_00.jpg', 0.6)
  tlabel(r, SCREEN.x + 0.1, SCREEN.y + SCREEN.h / 2 + 0.6, SCREEN.z, -90, () => t('musDoc'), 2.6)
  if (documentaryFor(hudState.lang)) {
    VideoPlayer.create(screen, { src: documentaryFor(hudState.lang), playing: true, loop: true, volume: 0 })
    Material.setBasicMaterial(screen, { texture: Material.Texture.Video({ videoPlayerEntity: screen }) })
    // in the player's language, once it's voiced in it (briefings.ts DOCUMENTARIES)
    engine.addSystem(() => {
      const want = documentaryFor(hudState.lang)
      const v = VideoPlayer.getMutableOrNull(screen)
      if (v && want && v.src !== want) v.src = want
    })
  } else tlabel(r, SCREEN.x + 0.1, SCREEN.y - SCREEN.h / 2 - 0.5, SCREEN.z, -90, () => t('musSoon'), 1.8, Color4.create(1, 0.8, 0.4, 1))

  // the specimens
  const C = { x: X(590), y: 3.2, z: 26 }
  const sun = model(r, 'star', C.x, C.y, C.z, 0.9)
  const layers = [
    { e: model(r, 'canopy_plates_p2', C.x, C.y, C.z, 1.15), tilt: Quaternion.fromEulerDegrees(12, 0, 8), rate: 9 },
    { e: model(r, 'canopy_fronds_p1', C.x, C.y, C.z, 1.15), tilt: Quaternion.fromEulerDegrees(-24, 0, 17), rate: -13 },
    { e: model(r, 'canopy_trunks', C.x, C.y, C.z, 1.15), tilt: Quaternion.fromEulerDegrees(31, 0, -21), rate: 19 }
  ]
  void sun
  tag(r, C.x - 2.4, 0, C.z, 90, 'musModel', 0.9)
  model(r, 'tendril', X(557), 0.85, 9.5, 2.2, true)
  glass(r, X(557), 2.4, 9.5, 3.8, 3.1, 2.8)
  tag(r, X(557), 0, 11.6, 180, 'musTendril', 0.8)
  const cases: [string, number, number, Key][] = [
    ['core_eye', 0.7, MUSEUM.walls[0], 'musRift'],
    ['flare', 0.5, MUSEUM.walls[1], 'musFlare']
  ]
  for (const [src, s, z, text] of cases) {
    if (src === 'core_eye') {
      // the rift tissue: a one-sided disc, so two of it back to back, each in its jagged rim (a billboard turned its
      // blank side to you: playtest "the rift tissue specimen can't be seen from any side now")
      for (const yaw of [90, -90]) {
        for (const part of ['core_eye', 'core_rim']) {
          const e = engine.addEntity()
          Transform.create(e, { parent: r, position: Vector3.create(MUSEUM.wx1 + 1.5, 1.6, z), rotation: Quaternion.fromEulerDegrees(0, yaw, 0), scale: Vector3.create(s, s, s) })
          GltfContainer.create(e, { src: `assets/models/${part}.glb` })
        }
      }
    } else model(r, src, MUSEUM.wx1 + 1.5, 1.6, z, s, true)
    glass(r, MUSEUM.wx1 + 1.5, 1.55, z, 1.7, 1.3, 1.7)
    tag(r, MUSEUM.wx1 + 3.0, 0, z, -90, text, 0.7)
  }
  // the sign over the doorway, both sides
  tlabel(r, MUSEUM.door.x0 - 0.1, 5.8, (MUSEUM.door.z0 + MUSEUM.door.z1) / 2, 90, () => t('musArchive'), 2.6)
  tlabel(r, MUSEUM.x0 + 0.15, 5.8, (MUSEUM.door.z0 + MUSEUM.door.z1) / 2, -90, () => t('musHangar'), 2)
  // lamps
  for (const [x, z] of [[X(566), 12.5], [X(566), 39.5], [X(586), 12.5], [X(586), 39.5]])
    {
      const l = engine.addEntity()
      Transform.create(l, { parent: r, position: Vector3.create(x, 7.5, z) })
      LightSource.create(l, { type: LightSource.Type.Point({}), color: Color3.create(1, 0.95, 0.85), intensity: 60000, range: 26 })
    }

  engine.addSystem((dt) => {
    for (const L of layers) {
      const t = Transform.getMutable(L.e)
      const deg = ((Date.now() / 1000) * L.rate) % 360
      t.rotation = Quaternion.multiply(L.tilt, Quaternion.fromEulerDegrees(0, deg, 0))
    }
    void dt
    // the documentary's sound only inside the museum
    if (documentaryFor(hudState.lang)) {
      const me = Transform.getOrNull(engine.PlayerEntity)
      const want = me && inMuseum(me.position) ? 0.9 : 0
      const v = VideoPlayer.getMutableOrNull(screen)
      if (v && v.volume !== want) v.volume = want
    }
  })
}
