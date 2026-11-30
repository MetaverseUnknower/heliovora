// The launch cutscene and the run's ends. When the squadron launches, every launching fighter flies its curve out of
// the bay into formation, and anyone aboard watches it through a short sequence of shots: the deck, the fighters
// dropping out of the bay, then the V with the dark star ahead. Then control hands over in formation. Shot down, you
// relaunch from the bay mouth. Won or lost, a card says so; then everyone is back on the deck.
import { cutActive } from './riftCut'
import { engine, inputSystem, InputAction, Transform } from '@dcl/sdk/ecs'
import { holdProgress, holdStep, newHold } from '../shared/controls'
import { getPlayer } from '@dcl/sdk/players'
import { ARENA } from '../shared/arena'
import { BAY, formationSlot, HANGAR, HANGAR_SPOTS, launchPath, LEAD, onDeck, returnSpot, SPAWN } from '../shared/formation'
import { forward } from '../shared/flight'
import { RunEvent } from '../shared/run'
import { LAUNCH_S } from '../shared/tuning'
import { RETURN_S } from '../shared/carrier'
import { add, scale, Vec3 } from '../shared/vec'
import { boomView, myBoom } from './explosion'
import { copilotState, startCopilot, stopCopilot } from './copilot'
import { PLANET_AT } from './arena'
import { fleetPose } from './fleet'
import { hudState } from './hudState'
import { t } from './lang'
import { bossView, fighterViews, mySeat, phaseAge, runView, seenAt } from './me'
import { onEvent, send } from './net'
import { pilotState, startPilot, stopPilot } from './pilot'
import { setDrawn } from './positions'
import { FighterModel, makeFighter, parkAvatar, placeCamera, placeFighter, TINTS, unparkAvatar, useCamera } from './rig'

const MID = (HANGAR.x0 + HANGAR.x1) / 2
const models: FighterModel[] = []
let watching = false
let wonAt = 0
let parkedAt = 0
let lastDeckReturn = 0

const nameOf = (a: string) => getPlayer({ userId: a })?.name || a.slice(0, 6)
const fmt = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`

/** Leave your fighter and go back to the carrier: hold Ctrl (the explorer's walk key, nothing in a fighter), or the
 *  HUD's button (playtest: "i cannot seem to get out of the camera once i go in"). The server frees the seat and the
 *  system below puts you back on the deck. */
export function leaveFighter(why: 2 | 3 = 3) {
  if (mySeat()) send({ kind: 'leave', why })
}

// the seat you last flew in: back from a mission you stand in front of its pad, facing your fighter (playtest: "can
// they be standing in front of their pilot pads instead of all in the same spot"); never had one: the deck's spawn
let lastSeat: { fighterId: number; seat: 'pilot' | 'copilot' } | null = null
function backOnDeck() {
  if (!lastSeat) return unparkAvatar(SPAWN, { x: SPAWN.x, y: 2, z: BAY.z })
  const at = returnSpot(lastSeat.fighterId, lastSeat.seat)
  const f = HANGAR_SPOTS[lastSeat.fighterId]
  unparkAvatar(at, { x: f.x, y: 2, z: f.z })
}

export function setupLaunch() {
  let hold = newHold()
  engine.addSystem(() => {
    // only while you fly or work the turret: never in the launch cutscene, where the parked avatar's keys misread
    const aboard = !!mySeat() && (hudState.mode === 'pilot' || hudState.mode === 'copilot')
    if (!aboard) {
      hold = newHold() // armed only by a release seen while aboard
      hudState.leaveHold = 0
      return
    }
    const r = holdStep(hold, inputSystem.isPressed(InputAction.IA_WALK), Date.now() / 1000)
    hold = r.state
    hudState.leaveHold = holdProgress(hold, Date.now() / 1000)
    if (r.fire) leaveFighter(2)
  })

  onEvent((e: RunEvent) => {
    if (e.kind === 'won') {
      wonAt = Date.now()
      const rv = runView()
      const crew = fighterViews()
        .filter((f) => f && f.pilot)
        .map((f) => (f.copilot ? `${nameOf(f.pilot)} & ${nameOf(f.copilot)}` : nameOf(f.pilot)))
        .join('\n')
      hudState.cardKey = '' // a keyed card (the arrival's) would show over this one
      hudState.card = `${t('starBurns')}\n\n${t('wonBody')}\n\n${t('time', { t: fmt(Date.now() - seenAt('fighting:' + (rv?.startedAt ?? 0))) })}\n\n${crew}`
      // over the reborn star, and gone before the Seedbearer jumps back in (playtest frames: it covered the arrival)
      hudState.cardUntil = Date.now() + (RETURN_S - 0.9) * 1000
    } else if (e.kind === 'lost') {
      // how close it came (the run's summaries: losses with it on 5% and 16% left looked like any other)
      const b = bossView()
      const left = b && b.maxHp > 0 ? Math.max(1, Math.ceil((b.hp / b.maxHp) * 100)) : 0
      hudState.cardKey = ''
      hudState.card = `${t('starLost')}\n\n${left ? `${t('lostLeft', { p: left })}\n` : ''}${t('lostBody')}`
      hudState.cardUntil = Date.now() + 11000
    } else if (e.kind === 'reset') {
      wonAt = 0
      stopPilot()
      stopCopilot()
      useCamera(false)
      if (parkedAt) backOnDeck()
      parkedAt = 0
      watching = false
      hudState.mode = 'hangar'
    }
  })

  engine.addSystem(() => {
    const rv = runView()
    const fv = fighterViews()
    const seat = mySeat()
    if (seat) lastSeat = { fighterId: seat.fighterId, seat: seat.seat }
    const t = phaseAge()
    if (rv?.phase === 'fighting') seenAt('fighting:' + rv.startedAt)
    // the squadron's launch takes LAUNCH_S; a latecomer's short one runs the same curve at double speed
    const launchT = (f: { id: number; launchAt: number }) =>
      rv?.phase === 'launching' ? t : ((Date.now() - seenAt(`launch:${f.id}:${f.launchAt}`)) / 1000) * 2

    // every launching fighter flies its curve
    fv.forEach((f) => {
      if (!f) return
      if (!models[f.id]) models[f.id] = makeFighter(f.id)
      const launching = f.state === 'launching' && (rv?.phase === 'launching' || rv?.phase === 'fighting')
      if (launching) {
        const p = launchPath(f.id, launchT(f))
        placeFighter(models[f.id], { ...p, bank: 0 })
        setDrawn(f.id, p)
      } else placeFighter(models[f.id], null)
    })

    // aboard a launching fighter: park, and watch the cutscene
    const mine = seat ? fv[seat.fighterId] : undefined
    if (mine?.state === 'launching' && (rv?.phase === 'launching' || rv?.phase === 'fighting')) {
      if (!watching) {
        watching = true
        parkAvatar()
        parkedAt = Date.now()
        useCamera(true)
        hudState.mode = 'watch'
        hudState.card = ''
      }
      const lt = launchT(mine)
      const u = lt / LAUNCH_S
      const p = launchPath(seat!.fighterId, lt)
      if (u < 0.3) placeCamera({ x: MID, y: 9, z: HANGAR.z0 + 3 }, { x: MID, y: 3, z: BAY.z })
      else if (u < 0.62) placeCamera({ x: MID + 46, y: 22, z: BAY.z + 34 }, p)
      else {
        const fw = forward(p.yaw, 0)
        placeCamera(add(add(p, scale(fw, -22)), { x: 0, y: 7, z: 0 }), ARENA.center)
      }
      return
    }

    // won: everyone aboard watches the star burn gold again, the camera circling it with the garden world beyond
    if (rv?.phase === 'won' && wonAt && parkedAt) {
      if (pilotState()) stopPilot()
      if (copilotState()) stopCopilot()
      useCamera(true)
      hudState.mode = 'watch'
      // from the south, drifting slowly: the reborn star on the left, the garden world blooming beyond it on the right
      const s = (Date.now() - wonAt) / 1000
      // then the Seedbearer jumps back in to take the squadron home: from out in the arena, looking back at its flank
      if (s >= RETURN_S - 0.7) {
        const k = s - (RETURN_S - 0.7)
        placeCamera({ x: MID + 150 - k * 3, y: 48 + k * 0.6, z: BAY.z + 190 }, { x: MID - 30, y: 26, z: 30 })
        return
      }
      const C = ARENA.center
      const cam = { x: C.x - 75 + s * 2, y: C.y + 20 + s * 0.6, z: C.z - ARENA.starR * 4.2 }
      const look = { x: C.x + (PLANET_AT.x - C.x) * 0.45, y: C.y + (PLANET_AT.y - C.y) * 0.45, z: C.z + (PLANET_AT.z - C.z) * 0.45 }
      placeCamera(cam, look)
      return
    }

    // into the fight: in formation straight after the launch, from the bay mouth after a relaunch or a late launch
    const flying = mine?.state === 'flying'
    if (flying && seat?.seat === 'pilot' && !pilotState()) {
      // straight out of a launch (the squadron's, or a latecomer's short one): in formation; after a relaunch: the bay
      const fresh = watching
      // a copilot who takes the stick keeps flying from where the fighter is
      const was = copilotState() ? fleetPose(seat.fighterId) : null
      if (copilotState()) stopCopilot()
      const at: { pos: Vec3; yaw: number } = was
        ? { pos: { x: was.x, y: was.y, z: was.z }, yaw: was.yaw }
        : fresh
          ? { pos: formationSlot(seat.fighterId, LEAD, 0), yaw: 0 }
          : { pos: { x: HANGAR_SPOTS[seat.fighterId].x, y: 12, z: BAY.z + 14 }, yaw: 0 }
      startPilot(seat.fighterId, at)
      parkedAt = parkedAt || Date.now()
      watching = false
    }
    if (flying && seat?.seat === 'copilot' && !copilotState()) {
      // a pilot who swapped seats (swap.ts) hands over the stick first
      if (pilotState()) stopPilot()
      startCopilot(seat.fighterId)
      parkedAt = parkedAt || Date.now()
      watching = false
    }
    if (!flying && pilotState()) stopPilot()
    if (!flying && copilotState()) stopCopilot()
    // shot down: watch the fight from the carrier's bay until the relaunch; out of spares: back on the deck
    if (mine?.state === 'down' && parkedAt && !cutActive()) {
      useCamera(true)
      // flown into the star: watch yourself go up first, the camera drawing back from the blast, then the bay
      const since = (Date.now() - myBoom.t0) / 1000
      if (myBoom.at && since < 3) {
        const v = boomView(myBoom.at, since)
        placeCamera(v.pos, v.look)
      } else placeCamera({ x: MID, y: 18, z: BAY.z + 6 }, ARENA.center)
    } else if (mine?.state === 'out' && parkedAt) {
      useCamera(false)
      backOnDeck()
      parkedAt = 0
      hudState.mode = 'hangar'
    }
    // not aboard and not on the deck (a scene reload leaves you where your avatar was parked, out under the stock sky;
    // or you walked out of the bay): back on the deck, retried until it takes
    if (!seat && !parkedAt && Date.now() - lastDeckReturn > 2000) {
      const me = Transform.getOrNull(engine.PlayerEntity)
      if (me && !onDeck(me.position)) {
        lastDeckReturn = Date.now()
        backOnDeck()
      }
    }
    // left your seat mid-fight, or never had one: back on the deck
    if (!seat && parkedAt && rv && rv.phase !== 'won' && rv.phase !== 'lost') {
      useCamera(false)
      backOnDeck()
      parkedAt = 0
      hudState.mode = 'hangar'
    }
  })
}
