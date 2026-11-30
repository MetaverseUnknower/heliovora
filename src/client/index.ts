import { engine } from '@dcl/sdk/ecs'
import { getExplorerInformation } from '~system/Runtime'
import { DEBUG } from '../config'
import { buildArena } from './arena'
import { setupAudio } from './audio'
import { setupDark } from './dark'
import { setupCheer } from './cheer'
import { setupSplash } from './splash'
import { setupSettings } from './settings'
import { setupRecords } from './records'
import { setupRecordsWall } from './recordsWall'
import { setupRiftCut } from './riftCut'
import { setupSwap } from './swap'
import { setupPractice } from './practice'
import { t } from './lang'
import { setupGuns } from './guns'
import { setupHud } from './hud'
import { hudState } from './hudState'
import { bossView, fighterViews, mySeat, phaseAge, runView } from './me'
import { COUNTDOWN_S } from '../shared/tuning'
import { send, setupNet } from './net'
import { setupPilot } from './pilot'
import { setupCopilot } from './copilot'
import { setupCallouts } from './callouts'
import { setupExplosions } from './explosion'
import { carrierMode, setupCarrier } from './carrier'
import { setupHangar } from './hangar'
import { setupMuseum } from './museum'
import { setupShowcase } from './showcase'
import { setupLaunch } from './launch'
import { setupFleet } from './fleet'
import { setupStarView } from './starView'
import { setupPhoneSky } from './phoneSky'

export function startClient() {
  getExplorerInformation({}).then((e) => (hudState.phone = e.platform === 'mobile')).catch(() => {})
  setupNet()
  buildArena()
  setupPhoneSky()
  setupStarView()
  setupGuns()
  setupPilot()
  setupFleet()
  setupCopilot()
  setupHud()
  setupDark()
  setupAudio()
  setupCheer()

  setupCarrier()
  setupCallouts()
  setupExplosions()
  setupHangar()
  setupMuseum()
  setupShowcase()
  setupSplash()
  setupSettings()
  setupRecords()
  setupRecordsWall()
  setupRiftCut()
  setupSwap()
  setupPractice()
  setupLaunch()

  let asked = 0
  engine.addSystem(() => {
    const rv = runView()
    const seat = mySeat()
    hudState.seated = !!seat
    const now = Date.now()
    // DEBUG: the first client boards pilot 0 by itself, a second rides along as its copilot
    if (DEBUG && rv && !seat && (rv.phase === 'waiting' || rv.phase === 'countdown' || rv.phase === 'fighting') && now - asked > 3000) {
      asked = now
      const pilot0 = fighterViews()[0]?.pilot
      send({ kind: 'board', fighter: 0, seat: pilot0 ? 'copilot' : 'pilot' })
    }
    const me = seat ? fighterViews()[seat.fighterId] : undefined
    if (me) hudState.hull = me.hull
    // the carrier's spares, for both crew (only the pilot's code set it: a copilot's SPARES read empty all run)
    if (me && rv) hudState.reserve = rv.reserve
    if (me?.state === 'down') {
      hudState.banner = carrierMode() === 'gone' ? t('shotDown') : `${t('shotDown')}\n${t('carrierBack')}`
      hudState.bannerIcon = carrierMode() === 'gone' ? 'warning' : 'radio'
      hudState.bannerUntil = now + 300
    } else if (me?.state === 'out') {
      hudState.banner = t('outOfSpares')
      hudState.bannerIcon = 'spares'
      hudState.bannerUntil = now + 300
    }
    const b = bossView()
    if (b) {
      hudState.bossHp = b.hp / b.maxHp
      hudState.bossAwake = !b.dormant
    }
    // the countdown is on the board over the bay; once you're aboard and parked it's in the HUD
    if (rv?.phase === 'countdown' && hudState.mode !== 'hangar' && hudState.mode !== 'splash') {
      hudState.banner = t('launchIn', { n: Math.max(0, Math.ceil(COUNTDOWN_S - phaseAge())) })
      hudState.bannerIcon = ''
      hudState.bannerUntil = now + 300
    }
  })
}
