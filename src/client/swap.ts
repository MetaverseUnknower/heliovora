// Swapping seats with your crewmate in flight (playtest: "can we add a button to swap pilot and copilot?"): the SWAP SEATS
// button asks; once the other asks too, within SWAP_MS, the server swaps them (run.ts swap) and the clients follow
// (launch.ts: the new pilot keeps flying from where the fighter is, the new copilot takes the turret).
import { engine } from '@dcl/sdk/ecs'
import { RunEvent } from '../shared/run'
import { SWAP_MS } from '../shared/tuning'
import { hudState } from './hudState'
import { t } from './lang'
import { fighterViews, mySeat } from './me'
import { onEvent, send } from './net'

let askedAt = -1e12 // when this player last asked
let theyAskedAt = -1e12 // when their crewmate did

/** Flying, with a crewmate aboard: the button shows. */
export function canSwap(): boolean {
  const s = mySeat()
  if (!s || (hudState.mode !== 'pilot' && hudState.mode !== 'copilot')) return false
  const f = fighterViews()[s.fighterId]
  return !!f && !!f.pilot && !!f.copilot && f.state === 'flying'
}
/** What the button says: ACCEPT SWAP when your crewmate has asked, REQUEST SENT once you have, else SWAP SEATS. */
export function swapState(): 'accept' | 'sent' | 'ask' {
  const now = Date.now()
  if (now - theyAskedAt <= SWAP_MS) return 'accept'
  if (now - askedAt <= SWAP_MS) return 'sent'
  return 'ask'
}
export function requestSwap() {
  if (!canSwap()) return
  askedAt = Date.now()
  send({ kind: 'swap' })
  if (Date.now() - theyAskedAt > SWAP_MS) banner(t('swapWaiting'), SWAP_MS)
}
const banner = (text: string, ms: number) => {
  hudState.banner = text
  hudState.bannerIcon = ''
  hudState.bannerUntil = Date.now() + ms
}

export function setupSwap() {
  onEvent((e: RunEvent) => {
    const s = mySeat()
    if (!s) return
    if (e.kind === 'swapAsk' && e.fighterId === s.fighterId && e.by !== s.seat) {
      theyAskedAt = Date.now()
      banner(t(e.by === 'pilot' ? 'swapAskPilot' : 'swapAskCopilot'), SWAP_MS)
    } else if (e.kind === 'swapped' && e.fighterId === s.fighterId) {
      askedAt = theyAskedAt = -1e12
      banner(t('swapDone'), 2500)
    }
  })
  // a request no one answered just runs out (the server forgets it too)
  engine.addSystem(() => {
    if (askedAt > 0 && Date.now() - askedAt > SWAP_MS) askedAt = -1e12
  })
}
