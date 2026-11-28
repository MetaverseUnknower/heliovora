import { engine } from '@dcl/sdk/ecs'
import { DEBUG } from '../config'
import { buildArena } from './arena'
import { setupDark } from './dark'
import { setupGuns } from './guns'
import { setupHud } from './hud'
import { hudState } from './hudState'
import { bossView, fighterViews, mySeat, runView } from './me'
import { send, setupNet } from './net'
import { pilotState, setupPilot, startPilot, stopPilot } from './pilot'
import { copilotState, setupCopilot, startCopilot, stopCopilot } from './copilot'
import { setupFleet } from './fleet'
import { setupStarView } from './starView'

export function startClient() {
  setupNet()
  buildArena()
  setupStarView()
  setupGuns()
  setupPilot()
  setupFleet()
  setupCopilot()
  setupHud()
  setupDark()

  // who flies: until the hangar exists (Task 10), the DEBUG build boards pilot 0 by itself
  let asked = 0
  engine.addSystem(() => {
    const rv = runView()
    const seat = mySeat()
    const now = Date.now()
    // a second debug client rides along as copilot 0
    if (DEBUG && rv && !seat && (rv.phase === 'waiting' || rv.phase === 'countdown' || rv.phase === 'fighting') && now - asked > 3000) {
      asked = now
      const pilot0 = fighterViews()[0]?.pilot
      send({ kind: 'board', fighter: 0, seat: pilot0 ? 'copilot' : 'pilot' })
    }
    const me = seat ? fighterViews()[seat.fighterId] : undefined
    const flying = seat?.seat === 'pilot' && me?.state === 'flying'
    if (flying && !pilotState()) startPilot(seat!.fighterId)
    if (!flying && pilotState()) stopPilot()
    const riding = seat?.seat === 'copilot' && me?.state === 'flying'
    if (riding && !copilotState()) startCopilot(seat!.fighterId)
    if (!riding && copilotState()) stopCopilot()
    if (me) hudState.hull = me.hull
    if (me?.state === 'down') {
      hudState.banner = 'SHOT DOWN — RELAUNCHING FROM THE CARRIER'
      hudState.bannerUntil = now + 300
    } else if (me?.state === 'out') {
      hudState.banner = 'OUT OF SPARE FIGHTERS'
      hudState.bannerUntil = now + 300
    }
    const b = bossView()
    if (b) {
      hudState.bossHp = b.hp / b.maxHp
      hudState.bossAwake = !b.dormant
    }
    if (rv?.phase === 'countdown') {
      hudState.banner = `LAUNCH IN ${Math.max(0, Math.ceil((rv.countdownEnds - rv.clock) / 1000))}`
      hudState.bannerUntil = now + 300
    }
  })
}
