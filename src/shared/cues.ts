// What to do right now (pure): one line under the reticle, the most urgent thing first. It teaches the fight's rhythm:
// watch it reach for you and dodge, then punish the opening. Returns a key for i18n.ts, so it reads in your language.
import { Key } from './i18n'
import { WAKE_HITS } from './tuning'

export type CueState = {
  held: boolean
  phone: boolean
  tendrilOnMe: boolean // a tendril is winding up at my fighter
  tooClose: boolean
  outOfBounds: boolean
  riftOpen: boolean
  inRange: boolean // close enough that shots count
  asleep?: number // while it sleeps: the shots that have stirred it so far
}
export type Cue = { key: Key | ''; tone: 'none' | 'danger' | 'warn' | 'go'; params?: Record<string, number> }

export function pilotCue(s: CueState): Cue {
  if (s.held) return { key: s.phone ? 'caughtJump' : 'caughtKeys', tone: 'danger' }
  if (s.tendrilOnMe) return { key: s.phone ? 'tendrilJump' : 'tendrilKeys', tone: 'danger' }
  if (s.tooClose) return { key: 'tooClose', tone: 'warn' }
  if (s.outOfBounds) return { key: 'returnFight', tone: 'warn' }
  if (s.asleep !== undefined) return { key: s.inRange ? 'wakeFire' : 'wakeRange', tone: 'go', params: { n: s.asleep, of: WAKE_HITS } }
  if (s.riftOpen) return { key: s.inRange ? 'riftFire' : 'riftRange', tone: 'go' }
  return { key: '', tone: 'none' }
}
