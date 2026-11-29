// The Species Showcase: a second Xenobotany Archive at the hangar's west end (playtest: "make that one a showcase of random
// discovered species in the Galaxy Gardeners game, with a link to that game"). The species Galaxy Gardeners players have
// discovered (tools/species_snapshot.py: their holographic scans, names, rarities, traits) hung on its walls, the rarest
// turning as a hologram on the central plinth, and on the far wall the game's banner (an iOS game): its website and its
// Decentraland World.
import {
  Billboard, BillboardMode, engine, GltfContainer, InputAction, LightSource, Material, MeshCollider, MeshRenderer, pointerEventsSystem,
  Transform
} from '@dcl/sdk/ecs'
import { Color3, Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { changeRealm, openExternalUrl } from '~system/RestrictedActions'
import { ARENA } from '../shared/arena'
import { MUSEUM, SHIFT, SHOWCASE, SHOWCASE_BANNER, speciesPlaces } from '../shared/museum'

/** A museum x (as authored, round 512) mirrored to the showcase and moved to this scene's middle. */
const M = (x: number) => ARENA.sceneMax - (x + SHIFT)
import { SHOWCASE_SPECIES } from '../shared/speciesShowcase'
import { traitIn } from '../shared/traits'
import { hudState } from './hudState'
import { carrierRoot } from './carrier'
import { label, panel, tlabel } from './museum'
import { t } from './lang'
import { Key } from '../shared/i18n'

const GAME_URL = 'https://galaxygardeners.app'
const WORLD = 'galaxygardeners.dcl.eth'
const RARITY: Record<string, Color4> = {
  common: Color4.create(0.88, 0.92, 0.96, 1),
  uncommon: Color4.create(0.45, 1, 0.55, 1),
  rare: Color4.create(0.4, 0.75, 1, 1),
  legendary: Color4.create(1, 0.8, 0.3, 1),
  mythic: Color4.create(0.85, 0.5, 1, 1)
}
const ORDER = ['common', 'uncommon', 'rare', 'legendary', 'mythic']
const RARITY_KEY: Record<string, Key> = { common: 'rCommon', uncommon: 'rUncommon', rare: 'rRare', legendary: 'rLegendary', mythic: 'rMythic' }
const rarity = (r: string) => (RARITY_KEY[r] ? t(RARITY_KEY[r]) : r.toUpperCase())

export function setupShowcase() {
  const r = carrierRoot()
  const room = engine.addEntity()
  Transform.create(room, { parent: r, position: Vector3.create(SHIFT, 0, 0), rotation: Quaternion.fromEulerDegrees(0, 180, 0) })
  GltfContainer.create(room, { src: 'assets/models/museum_west.glb' })

  // the species, each with its name in its rarity's colour, its rarity and its world
  for (const p of speciesPlaces()) {
    const s = SHOWCASE_SPECIES[p.slide]
    panel(r, p.x, p.y, p.z, p.w, p.h, p.yaw, `assets/images/species/${s.file}`, 0.9)
    const below = p.y - p.h / 2 - 0.35
    label(r, p.x, below, p.z + (p.yaw === 0 ? -0.05 : 0.05), p.yaw, s.name.toUpperCase(), 1.3, RARITY[s.rarity] ?? RARITY.common)
    tlabel(r, p.x, below - 0.42, p.z + (p.yaw === 0 ? -0.05 : 0.05), p.yaw, () => `${rarity(s.rarity)}  ·  ${s.traits.slice(0, 3).map((x) => traitIn(x, hudState.lang)).join(hudState.lang === 'zh' || hudState.lang === 'ja' ? '、' : ', ')}`, 0.7, Color4.create(0.7, 0.8, 0.85, 1))
    // who found it, over the scan (playtest: "can we add the discoverers of the species in the showcase"); the game's
    // own test accounts aren't credited
    const by = s.discoverer && !/-test\d*$/i.test(s.discoverer) ? s.discoverer : ''
    if (by) tlabel(r, p.x, p.y + p.h / 2 + 0.32, p.z + (p.yaw === 0 ? -0.05 : 0.05), p.yaw, () => t('shBy', { name: by.toUpperCase() }), 0.75, Color4.create(1, 0.85, 0.5, 1))
  }

  // the rarest find, a hologram turning on the central plinth
  const best = [...SHOWCASE_SPECIES].sort((a, b) => ORDER.indexOf(b.rarity) - ORDER.indexOf(a.rarity))[0]
  if (best) {
    const holo = engine.addEntity()
    Transform.create(holo, { parent: r, position: Vector3.create(M(590), 3.2, 26), scale: Vector3.create(3, 3, 1) })
    MeshRenderer.setPlane(holo)
    const tex = Material.Texture.Common({ src: `assets/images/species/${best.file}` })
    Material.setPbrMaterial(holo, { texture: tex, emissiveTexture: tex, emissiveColor: Color3.White(), emissiveIntensity: 1.1, castShadows: false })
    Billboard.create(holo, { billboardMode: BillboardMode.BM_Y })
    tlabel(r, M(590) + 1.75, 1.35, 26, -90, () => `${t('shRarest', { name: best.name.toUpperCase() })}\n${rarity(best.rarity)}`, 0.9, RARITY[best.rarity] ?? RARITY.common)
  }

  // the far wall: the game, and a way to it
  const b = SHOWCASE_BANNER
  label(r, b.x + 0.1, 8.1, b.z, -90, 'GALAXY GARDENERS', 4.5, Color4.create(1, 0.85, 0.45, 1))
  tlabel(r, b.x + 0.1, 7.0, b.z, -90, () => t('shSub'), 1.6)
  const link = panel(r, b.x, 3.9, b.z, 8.4, 4.41, -90, 'assets/images/galaxy-gardeners.jpg', 0.9)
  MeshCollider.setPlane(link)
  pointerEventsSystem.onPointerDown({ entity: link, opts: { button: InputAction.IA_POINTER, hoverText: 'Galaxy Gardeners for iOS: galaxygardeners.app', maxDistance: 30 } }, () => {
    openExternalUrl({ url: GAME_URL }).catch(() => {})
  })
  // under it, two ways there (playtest: "the galaxy gardeners link should have a link to the app's website and also a
  // link to the decentraland world"; it's an iOS game, the .app address its website): the website on the left as you face
  // it (+z), the World on the right
  button(b.x, 0.95, b.z + 2.25, () => t('shIos'), 'galaxygardeners.app', 'Open galaxygardeners.app', () => {
    openExternalUrl({ url: GAME_URL }).catch(() => {})
  })
  button(b.x, 0.95, b.z - 2.25, () => t('shVisit'), WORLD, 'Go to the Galaxy Gardeners World', () => {
    changeRealm({ realm: WORLD, message: 'Galaxy Gardeners, in Decentraland' }).catch(() => {})
  })

  function button(x: number, y: number, z: number, title: () => string, sub: string, hover: string, go: () => void) {
    const plate = engine.addEntity()
    Transform.create(plate, { parent: r, position: Vector3.create(x + 0.06, y, z), rotation: Quaternion.fromEulerDegrees(0, -90, 0), scale: Vector3.create(4.1, 1.15, 0.08) })
    MeshRenderer.setBox(plate)
    MeshCollider.setBox(plate)
    Material.setPbrMaterial(plate, { albedoColor: Color4.create(0.03, 0.16, 0.16, 1), emissiveColor: Color3.create(0.1, 0.55, 0.5), emissiveIntensity: 0.6, castShadows: false })
    pointerEventsSystem.onPointerDown({ entity: plate, opts: { button: InputAction.IA_POINTER, hoverText: hover, maxDistance: 30 } }, go)
    tlabel(r, x + 0.14, y + 0.17, z, -90, title, 1.35, Color4.create(1, 0.88, 0.5, 1))
    label(r, x + 0.14, y - 0.24, z, -90, sub, 0.95, Color4.create(0.55, 1, 0.92, 1))
  }

  // by the doorway: what this is
  tlabel(r, SHOWCASE.x1 - 0.1, 5.5, 35, 90, () => t('musShowcase'), 3.2, Color4.create(0.4, 1, 0.92, 1))
  tlabel(r, SHOWCASE.x1 - 0.1, 4.2, 35, 90, () => t('shIntro'), 1.2, Color4.create(0.85, 0.95, 1, 1))
  // the doorway's signs, both sides
  const dz = (MUSEUM.door.z0 + MUSEUM.door.z1) / 2
  tlabel(r, ARENA.sceneMax - MUSEUM.door.x0 + 0.1, 5.8, dz, -90, () => t('musShowcase'), 2.6)
  tlabel(r, SHOWCASE.x1 - 0.15, 5.8, dz, 90, () => t('musHangar'), 2)
  for (const [x, z] of [[M(566), 12.5], [M(566), 39.5], [M(586), 12.5], [M(586), 39.5]]) {
    const l = engine.addEntity()
    Transform.create(l, { parent: r, position: Vector3.create(x, 7.5, z) })
    LightSource.create(l, { type: LightSource.Type.Point({}), color: Color3.create(1, 0.95, 0.85), intensity: 60000, range: 26 })
  }
}
