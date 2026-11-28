// What to do right now (pure): one line under the reticle, the most urgent thing first. It teaches the fight's rhythm:
// watch it reach for you and dodge, then punish the opening. Returns a key for i18n.ts, so it reads in your language.
import { Key } from './i18n'

export type CueState = {
  held: boolean
  phone: boolean
  tendrilOnMe: boolean // a tendril is winding up at my fighter
  tooClose: boolean
  outOfBounds: boolean
  riftOpen: boolean
  inRange: boolean // close enough that shots count
}
export type Cue = { key: Key | ''; tone: 'none' | 'danger' | 'warn' | 'go' }

export function pilotCue(s: CueState): Cue {
  if (s.held) return { key: s.phone ? 'caughtJump' : 'caughtKeys', tone: 'danger' }
  if (s.tendrilOnMe) return { key: s.phone ? 'tendrilJump' : 'tendrilKeys', tone: 'danger' }
  if (s.tooClose) return { key: 'tooClose', tone: 'warn' }
  if (s.outOfBounds) return { key: 'returnFight', tone: 'warn' }
  if (s.riftOpen) return { key: s.inRange ? 'riftFire' : 'riftRange', tone: 'go' }
  return { key: '', tone: 'none' }
}
