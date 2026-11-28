// What to do right now (pure): one line under the reticle, the most urgent thing first. It teaches the fight's rhythm:
// watch it reach for you and roll, then punish the opening.
export type CueState = {
  held: boolean
  phone: boolean
  tendrilOnMe: boolean // a tendril is winding up at my fighter
  tooClose: boolean
  outOfBounds: boolean
  riftOpen: boolean
  inRange: boolean // close enough that shots count
}
export type Cue = { text: string; tone: 'none' | 'danger' | 'warn' | 'go' }

export function pilotCue(s: CueState): Cue {
  if (s.held) return { text: s.phone ? 'CAUGHT! MASH JUMP TO BREAK FREE' : 'CAUGHT! MASH A / D TO BREAK FREE', tone: 'danger' }
  if (s.tendrilOnMe) return { text: s.phone ? 'TENDRIL! DODGE (JUMP)' : 'TENDRIL! DODGE (1)', tone: 'danger' }
  if (s.tooClose) return { text: 'TOO CLOSE TO THE STAR', tone: 'warn' }
  if (s.outOfBounds) return { text: 'RETURN TO THE FIGHT', tone: 'warn' }
  if (s.riftOpen) return { text: s.inRange ? 'RIFT OPEN — FIRE!' : 'RIFT OPEN — GET IN RANGE', tone: 'go' }
  return { text: '', tone: 'none' }
}
