// The music (pure): which track plays when (tracks added by Unknower). The carrier music on the deck; Launch
// Authorization from 12 s before launch, landing as the cutscene ends; Starfall Protocol through the fight; Victory
// or the defeat sting (Fallen Squadron, clipped after its hit and faded) played right through, then the carrier music.
import { RunPhase } from './run'

export type Track = 'deck' | 'launch' | 'battle' | 'victory' | 'defeat'
export const MUSIC: Record<Track, { file: string; lengthS: number; loop: boolean; volume: number }> = {
  deck: { file: 'The_Unknown_Awaits.mp3', lengthS: 154.8, loop: true, volume: 0.5 },
  launch: { file: 'Launch_Authorization.mp3', lengthS: 19.96, loop: false, volume: 0.6 },
  battle: { file: 'Starfall_Protocol.mp3', lengthS: 308, loop: true, volume: 0.65 }, // playtest: "the music a lil bit louder during the fight" (was 0.45)
  victory: { file: 'Victory.mp3', lengthS: 29.6, loop: false, volume: 0.6 },
  defeat: { file: 'Fallen_Squadron_defeat.mp3', lengthS: 13, loop: false, volume: 0.6 }
}
export const LAUNCH_LEAD_S = 12

export type MusicState = {
  phase: RunPhase | null
  countdownLeftS: number
  inFight: boolean // flying, in a turret, or shot down and waiting to relaunch
  ended: { kind: 'won' | 'lost'; ago: number } | null // the last run's end, seconds ago
}

export function musicFor(s: MusicState): Track {
  if (s.ended?.kind === 'won' && s.ended.ago < MUSIC.victory.lengthS) return 'victory'
  if (s.ended?.kind === 'lost' && s.ended.ago < MUSIC.defeat.lengthS) return 'defeat'
  if (s.phase === 'launching' || (s.phase === 'countdown' && s.countdownLeftS <= LAUNCH_LEAD_S)) return 'launch'
  if (s.phase === 'fighting' && s.inFight) return 'battle'
  return 'deck'
}

/** Under the cockpit voice (callouts.ts) the music and the alarms drop to this share, so the warning is heard. */
export const DUCK = 0.6 // under the cockpit voice (was 0.45: with the voice quieter it needn't dip so far)
export const duck = (volume: number, speaking: boolean) => (speaking ? volume * DUCK : volume)
