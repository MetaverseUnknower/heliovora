// A kamikaze into the open rift, for everyone (playtest: "a kamikaze hit in the rift takes out a substantial amount of
// damage and shows everyone a cutscene"): the server holds the fight for `ms` (run.ts) while every camera cuts to the
// blast (shared/riftCut.ts), a far bigger one than a crash, the star roaring as it reels; who did it on a banner.
// Pilots and gunners are frozen meanwhile (pilot.ts, copilot.ts: cutActive), and the camera goes back after.
import { engine } from '@dcl/sdk/ecs'
import { getPlayer } from '@dcl/sdk/players'
import { riftShot } from '../shared/riftCut'
import { Vec3 } from '../shared/vec'
import { sfx } from './audio'
import { explode } from './explosion'
import { hudState } from './hudState'
import { t } from './lang'
import { fighterViews } from './me'
import { onEvent } from './net'
import { placeCamera, useCamera } from './rig'

let cut: { at: Vec3; t0: number; ms: number; hadCamera: boolean; second: boolean } | null = null
export const cutActive = () => !!cut

export function setupRiftCut() {
  onEvent((e) => {
    if (e.kind !== 'riftRam') return
    const f = fighterViews()[e.fighterId]
    const who = f?.pilot ? getPlayer({ userId: f.pilot })?.name || f.pilot.slice(0, 6) : ''
    cut = { at: e.at, t0: Date.now(), ms: e.ms, hadCamera: hudState.mode !== 'hangar', second: false }
    explode(e.at, 3)
    sfx('fx_explode', 1)
    sfx('roar', 1)
    hudState.banner = t('riftRammed', { name: who })
    hudState.bannerIcon = ''
    hudState.bannerUntil = Date.now() + e.ms
    hudState.warn = ''
  })
  engine.addSystem(() => {
    if (!cut) return
    const s = (Date.now() - cut.t0) / 1000
    if (s * 1000 >= cut.ms) {
      // on the deck the camera was the avatar's: hand it back; in a fighter its own camera takes over next frame
      if (!cut.hadCamera) useCamera(false)
      cut = null
      return
    }
    if (!cut.second && s > 0.35) {
      cut.second = true
      explode(cut.at, 2) // a second blast as the rift tears
    }
    useCamera(true)
    const v = riftShot(cut.at, s)
    placeCamera(v.pos, v.look)
  })
}
