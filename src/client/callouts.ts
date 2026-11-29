import { voiceVolume } from '../shared/settings'
// The cockpit voice (shared/callouts.ts decides what to say; assets/sounds/vo/<lang>/<key>.mp3 says it, in your
// language). Heard by whoever's flying: the pilot gets every call, the copilot those about the fighter and the fight.
import { engine } from '@dcl/sdk/ecs'
import { calloutStep, newCallouts } from '../shared/callouts'
import { CALLOUT_LENGTHS } from '../shared/calloutLengths'
import { play } from './audio'
import { myBoom } from './explosion'
import { hudState } from './hudState'
import { bossView, fighterViews, mySeat, runView } from './me'

export function setupCallouts() {
  let s = newCallouts()
  engine.addSystem(() => {
    const seat = mySeat()
    const fv = fighterViews()
    const mine = seat ? fv[seat.fighterId] : undefined
    const rv = runView()
    const b = bossView()
    const pilot = seat?.seat === 'pilot'
    const flying = mine?.state === 'flying' && rv?.phase === 'fighting' && Date.now() - myBoom.t0 >= 4000
    const v = hudState.voice
    const r = calloutStep(
      s,
      {
        tendrilOnMe: pilot && v.tendrilOnMe,
        inArc: flying && hudState.inArc,
        held: !!mine?.held,
        wingmateHeld: fv.some((f) => f && f.id !== mine?.id && f.held && f.state === 'flying'),
        tooClose: !!seat && v.tooClose, // pilot or copilot (copilot.ts sets it from the shared ship)
        outOfBounds: pilot && v.outOfBounds,
        firedOutOfRange: pilot && v.firedOutOfRange,
        inRange: pilot && v.inRange,
        riftOpen: !!b?.open,
        inhale: !!b?.inhale,
        hull: mine?.hull ?? 100,
        starHp: b ? b.hp / b.maxHp : 1,
        // your own crash into the star counts the moment it happens (the server's down follows a beat later)
        down: mine?.state === 'down' || (!!seat && Date.now() - myBoom.t0 < 4000),
        flying,
        reserve: rv?.reserve ?? 0
      },
      Date.now() / 1000
    )
    s = r.state
    v.firedOutOfRange = false
    if (r.say) {
      play('voice', `assets/sounds/vo/${hudState.lang}/${r.say}.mp3`, voiceVolume(hudState.voiceLevel)) // the player's setting (0.75 by default: was 1)
      hudState.voiceUntil = Date.now() + (CALLOUT_LENGTHS[r.say] ?? 2) * 1000
    }
  })
}
