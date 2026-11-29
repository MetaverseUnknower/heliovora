// The possessed star, drawn from the synced BossState and the server's events: the crust breathing over the gold,
// the rift turning to face whoever it hunts and opening when it can be hurt, tendrils reaching for where you'll be,
// flares, the great inhale, the roar, and the moment the crust falls away and the star burns gold again.
import { engine, Entity, GltfContainer, GltfNodeModifiers, LightSource, Material, MeshRenderer, Transform } from '@dcl/sdk/ecs'
import { Color3, Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { hudState } from './hudState'
import { ARENA } from '../shared/arena'
import { RunEvent } from '../shared/run'
import { shaftDir } from '../shared/boss'
import { add, dist, norm, scale, sub, Vec3 } from '../shared/vec'
import { bloom, wilt } from './arena'
import { bossView, seenAt } from './me'
import { onEvent } from './net'
import { stepArcs } from './plasmaArcs'
import { drawnAt } from './positions'
import { victory } from '../shared/victory'
import { SHARD_CENTRES, SHARD_LAYERS } from '../shared/canopyShards'

const C = ARENA.center
const V = (p: Vec3) => Vector3.create(p.x, p.y, p.z)
const up = Vector3.Up()

/** t0: when it left the star, on this client's clock (volleys keep the server's spacing between flares). */
export type Flare = { origin: Vec3; dir: Vec3; speed: number; t0: number; e: Entity; hitMe: boolean }
let volley = { serverAt: 0, localAt: 0 }
export const flares: Flare[] = []
export const starParts = { star: 0 as Entity, shell: 0 as Entity, rim: 0 as Entity, eye: 0 as Entity }
export const starFx = { shake: 0 }
/** Tendril shapes this frame (base → tip), for the guns to hit. Keyed by the fighter they reach for. */
export const tendrilLines = new Map<number, { a: Vec3; b: Vec3 }>()

function model(src: string, s = 1): Entity {
  const e = engine.addEntity()
  Transform.create(e, { position: V(C), scale: Vector3.create(s, s, s) })
  GltfContainer.create(e, { src: `assets/models/${src}.glb` })
  return e
}

/** Where on the star's surface something facing `to` comes out. */
const surface = (to: Vec3, out = 1.02) => add(C, scale(norm(sub(to, C)), ARENA.starR * out))

export function setupStarView() {
  const R = ARENA.starR
  starParts.star = model('star', R)
  starParts.shell = model('star_shell', R)
  starParts.rim = model('core_rim', R * 0.55)
  starParts.eye = model('core_eye', R * 0.55)
  const corona = engine.addEntity()
  Transform.create(corona, { position: V(C), scale: Vector3.create(ARENA.coronaR * 2, ARENA.coronaR * 2, ARENA.coronaR * 2) })
  MeshRenderer.setSphere(corona)
  const glow = engine.addEntity()
  Transform.create(glow, { position: V(C) })
  LightSource.create(glow, { type: LightSource.Type.Point({}), color: Color3.create(0.75, 0.35, 1), intensity: 400000, range: ARENA.radius * 2 })

  const tendrils: Entity[] = []
  const tendril = (i: number) => {
    while (tendrils.length <= i) {
      const e = engine.addEntity()
      Transform.create(e, { scale: Vector3.Zero() })
      GltfContainer.create(e, { src: 'assets/models/tendril.glb' })
      tendrils.push(e)
    }
    return tendrils[i]
  }

  const streaks: { e: Entity; dir: Vec3; t0: number }[] = []
  for (let i = 0; i < 36; i++) {
    const e = engine.addEntity()
    Transform.create(e, { scale: Vector3.Zero() })
    MeshRenderer.setCylinder(e, 0.15, 0.4)
    Material.setPbrMaterial(e, { albedoColor: Color4.create(0.85, 0.6, 1, 0.6), emissiveColor: Color3.create(0.8, 0.5, 1), emissiveIntensity: 4, transparencyMode: 2, castShadows: false })
    const a = i * 2.39996
    const y = 1 - (2 * (i + 0.5)) / 36
    const r = Math.sqrt(1 - y * y)
    streaks.push({ e, dir: { x: Math.cos(a) * r, y, z: Math.sin(a) * r }, t0: (i * 0.137) % 1 })
  }
  // the canopy's three layers: [models per phase], axis tilt, degrees a second
  const layer = (src: (phase: number) => string, tilt: Quaternion, rate: number) => {
    const e = engine.addEntity()
    Transform.create(e, { position: V(C), scale: Vector3.Zero() })
    return { e, src, tilt, rate, angle: Math.random() * 360, shown: '' }
  }
  let bloomed = false
  // on the win the canopy falls away in pieces (playtest: "the dyson sphere should fall away in pieces after a
  // victory"): each layer's 12 shards (tools/blender/canopy.py, shared/canopyShards.ts) take over from it where it
  // stood, turned as it was, and fly out from where they sat, tumbling, each at its own pace
  type Shard = { e: Entity; layer: number; c: Vector3; speed: number; spin: Vector3 }
  const shards: Shard[] = []
  let shardFrom: Quaternion[] | null = null // each layer's turn when it broke
  const hash = (n: number) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x) }
  function makeShards() {
    SHARD_LAYERS.forEach((layer, li) =>
      SHARD_CENTRES[layer].forEach((c, k) => {
        if (!c) return
        const e = engine.addEntity()
        Transform.create(e, { position: V(C), scale: Vector3.Zero() })
        GltfContainer.create(e, { src: `assets/models/canopy_shard_${layer}_${String(k).padStart(2, '0')}.glb` })
        const n = li * 12 + k
        shards.push({ e, layer: li, c: Vector3.create(c[0], c[1], c[2]), speed: 0.7 + 0.7 * hash(n), spin: Vector3.create(hash(n + 1) * 2 - 1, hash(n + 2) * 2 - 1, hash(n + 3) * 2 - 1) })
      })
    )
  }
  const canopy = [
    layer((p) => `canopy_plates_p${p}`, Quaternion.fromEulerDegrees(12, 0, 8), 2.2),
    layer((p) => (p >= 3 ? 'canopy_fronds_p3' : 'canopy_fronds_p1'), Quaternion.fromEulerDegrees(-24, 0, 17), -3.4),
    layer(() => 'canopy_trunks', Quaternion.fromEulerDegrees(31, 0, -21), 5.1)
  ]
  let faceDir = Vector3.Forward()
  let shownCrust = 'star_shell'
  // asleep it is a hole in the stars: an unlit black ball (a lit crust caught the explorer's sky and read as a moon)
  const sleeper = engine.addEntity()
  Transform.create(sleeper, { position: V(C), scale: Vector3.Zero() })
  GltfContainer.create(sleeper, { src: 'assets/models/dome.glb' }) // unlit, fogless black (the SDK's unlit takes fog)
  const shaftEs: Entity[] = []
  let eyeOpen = 0
  let stirAt = -1e12
  let glowShown = ''
  let roar = 0
  let inhaleUntil = 0
  let dead = false
  let deadAt = 0

  onEvent((e: RunEvent) => {
    if (e.kind === 'flare') {
      const f = engine.addEntity()
      Transform.create(f, { position: V(e.origin), rotation: Quaternion.fromToRotation(up, V(e.dir)), scale: Vector3.create(3, 6, 3) })
      GltfContainer.create(f, { src: 'assets/models/flare.glb' })
      // the first flare of a volley leaves now; the rest keep their spacing
      if (e.at - volley.serverAt > 1000 || e.at < volley.serverAt) volley = { serverAt: e.at, localAt: Date.now() }
      flares.push({ origin: e.origin, dir: e.dir, speed: e.speed, t0: volley.localAt + (e.at - volley.serverAt), e: f, hitMe: false })
    } else if (e.kind === 'roar') roar = 1
    else if (e.kind === 'stir') stirAt = Date.now() // a shot while it sleeps: it stirs, an ultraviolet shudder
    else if (e.kind === 'inhale') inhaleUntil = Date.now() + e.ms
    else if (e.kind === 'dead') {
      dead = true
      deadAt = Date.now()
    } else if (e.kind === 'reset' || e.kind === 'launch') {
      if (dead || e.kind === 'reset') wilt()
      dead = false
    }
  })

  engine.addSystem((dt) => {
    const now = Date.now()
    const b = bossView()

    // the crust breathes; it swells on a roar; it falls away when the star is saved
    roar = Math.max(0, roar - dt * 1.2)
    starFx.shake = Math.max(starFx.shake - dt * 2, roar * 0.6)
    const breathe = 1 + 0.015 * Math.sin(now / 600) + 0.12 * roar
    // the win (shared/victory.ts): the canopy falls away, the prominences calm, the star grows back to its full size;
    // the garden world blooms as the last of the canopy goes
    const v = dead ? victory((now - deadAt) / 1000) : null
    if (v && v.canopyGone && !bloomed) {
      bloom()
      bloomed = true
    }
    if (!dead) bloomed = false
    // practice (the splash): a plain sun, burning gold, to fly round (playtest; shared/practiceSky.ts)
    const sun = hudState.mode === 'splash' && !dead
    const shine = dead || sun
    const asleep = !shine && (!b || b.dormant)
    // the canopy (LIV-241, tools/blender/canopy.py): plates, fronds and trunks round the star, each layer turning on its
    // own tilted axis so the pieces slide past each other; sealed asleep and in phase 1, cracking in 2, torn in 3; on
    // the win its layers fall away from the star, each its own way, tumbling, and are gone. The old crust and the black
    // sleeping ball are retired.
    const fall = v ? v.fall : 0
    // whole while it holds; on the win its shards take over (below)
    const canopyS = sun || v ? 0 : R * breathe
    const phase = !b || b.dormant ? 1 : b.phase
    canopy.forEach((c, li) => {
      const src = c.src(phase)
      if (src !== c.shown) {
        c.shown = src
        GltfContainer.createOrReplace(c.e, { src: `assets/models/${src}.glb` })
      }
      const t = Transform.getMutable(c.e)
      t.scale = Vector3.create(canopyS, canopyS, canopyS)
      if (!v) {
        c.angle += dt * c.rate
        t.rotation = Quaternion.multiply(c.tilt, Quaternion.fromEulerDegrees(0, c.angle, 0))
      }
      void li
    })
    const weakNow = b && !b.dormant ? 1 - b.hp / b.maxHp : 0
    // asleep: a lightless black mass (playtest: "make the entire biological dyson sphere a lightless black mass for the
    // first three shots"); awake: its fronds' ultraviolet glow rises as it weakens (only re-materialled when it changes)
    const glowMode = !b || shine ? 'none' : b.dormant ? 'black' : `uv${Math.round(weakNow * 20)}`
    if (glowMode !== glowShown) {
      glowShown = glowMode
      canopy.forEach((c, li) => {
        if (glowMode === 'none') GltfNodeModifiers.deleteFrom(c.e)
        else if (glowMode === 'black') GltfNodeModifiers.createOrReplace(c.e, { modifiers: [{ path: '', material: { material: { $case: 'pbr', pbr: { albedoColor: Color4.create(0.004, 0.004, 0.006, 1), roughness: 1, metallic: 0, emissiveIntensity: 0 } } } }] })
        else if (li === 1) {
          const k = Number(glowMode.slice(2)) / 20
          const tex = Material.Texture.Common({ src: 'assets/images/canopy_frond.jpg' })
          GltfNodeModifiers.createOrReplace(c.e, { modifiers: [{ path: '', material: { material: { $case: 'pbr', pbr: { texture: tex, emissiveTexture: tex, emissiveColor: Color3.create(0.8, 0.5, 1), emissiveIntensity: 0.6 + 3.4 * k, roughness: 0.7 } } } }] })
        } else GltfNodeModifiers.deleteFrom(c.e)
      })
    }
    // plasma looping out of the cracks as it breaks apart, and erupting as it bursts (plasmaArcs.ts)
    // the shards: from where they sat in each layer as it broke, out and away, tumbling, shrinking to nothing at the end
    if (v && !v.canopyGone) {
      if (!shards.length) makeShards()
      if (!shardFrom) shardFrom = canopy.map((c) => Quaternion.multiply(c.tilt, Quaternion.fromEulerDegrees(0, c.angle, 0)))
      const Rs = R * (1 + 0.015 * Math.sin(now / 600))
      const fade = fall > 0.7 ? (1 - fall) / 0.3 : 1
      for (const sh of shards) {
        const q = shardFrom[sh.layer]
        const home = Vector3.rotate(Vector3.scale(sh.c, Rs), q)
        const out = Vector3.scale(Vector3.normalize(home), R * 3.2 * sh.speed * fall * fall)
        const t = Transform.getMutable(sh.e)
        t.position = Vector3.add(V(C), Vector3.add(home, out))
        t.rotation = Quaternion.multiply(Quaternion.fromEulerDegrees(sh.spin.x * 200 * fall, sh.spin.y * 200 * fall, sh.spin.z * 200 * fall), q)
        t.scale = Vector3.create(Rs * fade, Rs * fade, Rs * fade)
      }
    } else if (shards.length) {
      for (const sh of shards) Transform.getMutable(sh.e).scale = Vector3.Zero()
      if (!v) shardFrom = null
    }
    // ...and on the win they rage, then calm, rooted on the star itself as it grows
    stepArcs({ dormant: !b || b.dormant, phase, hpFrac: b ? b.hp / b.maxHp : 1, victory: v ? v.arcs : undefined, hidden: sun || (!dead && !b), canopyScale: v ? v.star : canopyS / R || 1 })
    Transform.getMutable(sleeper).scale = Vector3.Zero()
    Transform.getMutable(starParts.shell).scale = Vector3.Zero()
    // the gold star: just inside the canopy while it holds, full size once it's free (or in practice)
    const starS = sun ? R * 1.1 : v ? R * v.star : R * 0.92
    Transform.getMutable(starParts.star).scale = Vector3.create(starS, starS, starS)
    const light = LightSource.getMutable(glow)
    light.color = shine ? Color3.create(1, 0.78, 0.4) : Color3.create(0.75, 0.35, 1)
    // asleep it gives no light at all; awake, more starlight escapes its cracks the weaker it gets
    const weak = b ? 1 - b.hp / b.maxHp : 0
    light.active = shine || (!!b && !b.dormant)
    light.intensity = shine ? 900000 : 150000 + 700000 * weak
    const crust = !b || b.dormant ? 'star_shell_dormant' : b.phase >= 3 ? 'star_shell_p3' : b.phase === 2 ? 'star_shell_p2' : 'star_shell'
    if (crust !== shownCrust) {
      shownCrust = crust
      GltfContainer.createOrReplace(starParts.shell, { src: `assets/models/${crust}.glb` })
    }
    // shafts of starlight sweeping out of the cracks
    const shafts = shine || !b ? [] : b.shafts
    while (shaftEs.length < shafts.length) {
      const e = engine.addEntity()
      Transform.create(e, { position: V(C) })
      // a narrow beam's core, fanning out a little from the star (playtest: drawn as wide as its 6° danger cone, in a
      // 500 m arena it was a wall of flat yellow ~100 m across that washed the whole screen amber). The danger is
      // still the cone (boss.ts), and the blinding white-out when it sweeps over you shows it.
      MeshRenderer.setCylinder(e, 0.4, 1)
      Material.setBasicMaterial(e, { diffuseColor: Color4.create(1, 0.86, 0.5, 1), castShadows: false })
      shaftEs.push(e)
    }
    shaftEs.forEach((e, i) => {
      const sft = shafts[i]
      const t = Transform.getMutable(e)
      if (!sft) {
        t.scale = Vector3.Zero()
        return
      }
      const d = shaftDir({ ...sft, t0: seenAt(`shaft:${sft.t0}:${sft.yaw0}`) }, now)
      const L = ARENA.radius * 1.1
      t.position = V(add(C, scale(d, ARENA.starR + L / 2))) // from the star's surface outward
      t.rotation = Quaternion.fromToRotation(up, V(d))
      t.scale = Vector3.create(8, L, 8)
    })

    // the rift turns to face its target and opens when it can be hurt
    // the rift stays where it opened: on the side facing whoever has hurt it most (boss.ts openCore), not turning to
    // follow anyone (playtest: "the rift should ideally stay in place to make it harder, rather than being a billboard");
    // it slides to its new place when it next opens elsewhere
    if (b?.riftDir && (b.riftDir.x || b.riftDir.y || b.riftDir.z)) {
      const want = Vector3.normalize(V(b.riftDir))
      faceDir = Vector3.normalize(Vector3.lerp(faceDir, want, Math.min(1, dt * 6)))
    }
    eyeOpen += ((b?.open ? 1 : 0) - eyeOpen) * Math.min(1, dt * 8)
    const at = Vector3.add(V(C), Vector3.scale(faceDir, R * 1.02 * breathe))
    const rot = Quaternion.lookRotation(faceDir)
    const vis = shine || !b || b.dormant ? 0 : 1
    const rs = R * 0.55 * vis
    Object.assign(Transform.getMutable(starParts.rim), { position: at, rotation: rot, scale: Vector3.create(rs, rs * (0.5 + 0.5 * eyeOpen), rs) })
    Object.assign(Transform.getMutable(starParts.eye), {
      position: Vector3.add(at, Vector3.scale(faceDir, 0.05)),
      rotation: rot,
      scale: Vector3.create(rs, rs * (0.06 + 0.94 * eyeOpen), rs)
    })

    // the corona: a faint haze, swelling while it inhales
    const inhaling = now < inhaleUntil || !!b?.inhale
    const cs = ARENA.coronaR * 2 * (inhaling ? 1.3 + 0.08 * Math.sin(now / 90) : 1)
    const hidden = !shine && (!b || b.dormant)
    Transform.getMutable(corona).scale = hidden ? Vector3.Zero() : Vector3.create(cs, cs, cs)
    // asleep, it gives nothing away: no haze at all
    // faint (playtest frames: its violet haze hid the canopy; the explorer doesn't dim a glow by its transparency, so
    // the glow is what's turned down), strong only while it inhales, when the swelling haze is the warning
    // the photosynthesis backfiring (playtest: "gradually become more emissive and radioactive UV light emitting ...
    // converting the sun's light into light it can't use for itself"): the haze rises with the damage; a stir flashes it
    const stir = Math.max(0, 1 - (now - stirAt) / 700)
    const ca = shine ? 0.12 : stir > 0 ? 0.2 * stir : !b || b.dormant ? 0 : inhaling ? 0.25 : 0.04 + 0.16 * weakNow
    Material.setPbrMaterial(corona, {
      albedoColor: shine ? Color4.create(1, 0.75, 0.3, ca) : Color4.create(0.7, 0.25, 1, ca),
      emissiveColor: shine ? Color3.create(1, 0.7, 0.3) : Color3.create(0.6, 0.2, 1),
      emissiveIntensity: shine ? 0.8 : stir > 0 ? 2.5 * stir : inhaling ? 1.6 : 0.12 + 1.3 * weakNow,
      transparencyMode: 2,
      castShadows: false
    })

    // while it inhales, streaks of light rush in from the dark toward it
    for (const st of streaks) {
      const t = Transform.getMutable(st.e)
      if (!inhaling || dead) {
        t.scale = Vector3.Zero()
        continue
      }
      const u = (now / 1200 + st.t0) % 1
      const far = ARENA.coronaR + (ARENA.radius * 0.8 - ARENA.coronaR) * (1 - u * u)
      t.position = V(add(C, scale(st.dir, far)))
      t.rotation = Quaternion.fromToRotation(up, V(st.dir))
      t.scale = Vector3.create(1, 10 + 25 * u, 1)
    }

    // tendrils: reaching for where their target will be during a wind-up; holding on during a grab
    let n = 0
    tendrilLines.clear()
    const draw = (a: Vec3, tip: Vec3, w: number, fighterId: number) => {
      const e = tendril(n++)
      const d = sub(tip, a)
      const l = Math.max(0.1, dist(tip, a))
      Object.assign(Transform.getMutable(e), {
        position: V(a),
        rotation: Quaternion.fromToRotation(up, V(norm(d))),
        scale: Vector3.create(w, l, w)
      })
      tendrilLines.set(fighterId, { a, b: tip })
    }
    if (b && !dead) {
      for (const w of b.windups) {
        if (w.attack !== 'tendril') continue
        const u = Math.max(0, Math.min(1, (now - seenAt(`windup:${w.targetId}:${w.at}`)) / w.ms))
        const base = surface(w.aim)
        draw(base, add(base, scale(sub(w.aim, base), 0.15 + 0.85 * u * u)), 3 + 1.5 * Math.sin(now / 50), w.targetId)
      }
      for (const id of b.grabs) {
        const p = drawnAt(id)
        if (p) draw(surface(p), p, 3.5 + 0.6 * Math.sin(now / 80), id)
      }
    }
    for (let i = n; i < tendrils.length; i++) Transform.getMutable(tendrils[i]).scale = Vector3.Zero()

    // flares fly out and fade after six seconds
    for (let i = flares.length - 1; i >= 0; i--) {
      const f = flares[i]
      const t = (now - f.t0) / 1000
      if (t > 6 || dead) {
        engine.removeEntity(f.e)
        flares.splice(i, 1)
        continue
      }
      const p = add(f.origin, scale(f.dir, f.speed * Math.max(0, t)))
      Transform.getMutable(f.e).position = V(p)
    }
  })
}

/** Where a flare is now (server time), for the pilot's own hit check. */
/** Where a flare is at `now` (this client's clock). */
export const flareAt = (f: Flare, now: number) => add(f.origin, scale(f.dir, f.speed * Math.max(0, (now - f.t0) / 1000)))
