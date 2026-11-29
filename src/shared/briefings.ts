// The briefing videos (story and controls), one per language. Streamed from a URL rather than
// shipped in the scene: a World holds 100 MB in all (36 MB for an ENS name) and nine videos won't fit beside the game.
// A language without one shows the controls panel instead.
import { Lang } from './i18n'

export const BRIEFING_VIDEOS: Partial<Record<Lang, string>> = {
  // made by tools/briefing.py (English first; the rest once it's approved). Played from the scene for now: before
  // deploying, host it and put its URL here (it's 8 MB)
  en: 'assets/videos/briefing_en.mp4'
}

/** The Heliovora documentary (../Heliovora-Documentary), on the museum's screen: it's long (~400 MB), so it streams from
 *  a URL. Until it's hosted the screen shows its title slide and COMING SOON. */
export const DOCUMENTARY_VIDEO = ''
