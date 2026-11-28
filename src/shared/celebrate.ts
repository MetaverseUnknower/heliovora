// The winners cheer (pure): back on the carrier's deck while the Victory music is still playing, everyone who flew
// the winning run puts their hands in the air and claps, in turn (playtest: "make all the winning players do the
// handsair and clap emotes when they come back to the station while the victory song is still playing").
import { MUSIC } from './music'

export const CHEER_EVERY_S = 3.2
export type Cheer = 'handsair' | 'clap'

export function celebrate(s: { winner: boolean; onDeck: boolean; sinceWonS: number; lastCheerS: number; lastEmote: Cheer | null }): Cheer | null {
  if (!s.winner || !s.onDeck || s.sinceWonS >= MUSIC.victory.lengthS) return null
  if (s.sinceWonS - s.lastCheerS < CHEER_EVERY_S - 1e-6) return null
  return s.lastEmote === 'handsair' ? 'clap' : 'handsair'
}
