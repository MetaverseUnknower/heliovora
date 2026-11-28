// Flying in the dark: the radar dish, the glare of looking into the star's cracks, and the white-out when a shaft of
// its light sweeps over you (the server has already seen it, and the star is coming for you).
import { engine } from '@dcl/sdk/ecs'
import { ARENA, PLANET } from '../shared/arena'
import { BAY, HANGAR } from '../shared/formation'
import { radarBlip } from '../shared/radar'
import { glareFrom } from '../shared/glare'
import { RunEvent } from '../shared/run'
import { dot, norm, sub, Vec3 } from '../shared/vec'
import { hudState } from './hudState'
import { bossView, fighterViews, mySeat } from './me'
import { onEvent } from './net'
import { drawnAt } from './positions'
import { flareAt, flares } from './starView'

// the whole arena fits on the dish from anywhere in it (radius 500): the star, your wingmates, the carrier you
// launched from and the garden world past the edge are your landmarks
const RANGE = 560
/** Where I am and where I'm looking, set by the pilot or copilot code each frame. */
/** `planet`: the practice sky's planet while you practise (practice.ts), for the radar. */
export const view = { at: null as null | { x: number; y: number; z: number; yaw: number }, cam: null as null | Vec3, look: null as null | Vec3, planet: null as null | Vec3 }

export function setupDark() {
  onEvent((e: RunEvent) => {
    const seat = mySeat()
    if (e.kind === 'blind' && seat && e.fighterId === seat.fighterId) {
      hudState.blindUntil = Date.now() + e.ms
      hudState.blindMs = e.ms
    }
  })
  engine.addSystem(() => {
    const b = bossView()
    const me = view.at
    const seat = mySeat()
    // glare: looking into the cracks, worse the weaker it is
    if (b && view.cam && view.look && !b.dormant) {
      const fwd = norm(sub(view.look, view.cam))
      const toStar = norm(sub(ARENA.center, view.cam))
      hudState.glare = glareFrom(dot(fwd, toStar), 1 - b.hp / b.maxHp, b.phase)
    } else hudState.glare = 0
    // the radar
    const blips: typeof hudState.radar = []
    if (me) {
      blips.push({ ...radarBlip(me, { x: (HANGAR.x0 + HANGAR.x1) / 2, y: 6, z: BAY.z }, RANGE), kind: 'home' })
      blips.push({ ...radarBlip(me, PLANET.c, RANGE), kind: 'world' })
      blips.push({ ...radarBlip(me, ARENA.center, RANGE), kind: 'star' })
      // practising: the planet circling the sun, to chase and slingshot round (its pull is real there)
      if (view.planet) blips.push({ ...radarBlip(me, view.planet, RANGE), kind: 'world' })
      for (const f of fighterViews()) {
        if (!f || (seat && f.id === seat.fighterId)) continue
        const p = drawnAt(f.id)
        if (p) blips.push({ ...radarBlip(me, p, RANGE), kind: 'mate' })
      }
      // (not while practising: the real fight's tendrils and flares aren't in your sky)
      if (b && !b.dormant && !view.planet) {
        for (const w of b.windups) blips.push({ ...radarBlip(me, w.aim, RANGE), kind: 'threat' })
        const sNow = Date.now()
        for (const f of flares) blips.push({ ...radarBlip(me, flareAt(f, sNow), RANGE), kind: 'threat' })
      }
    }
    hudState.radar = blips
  })
}
