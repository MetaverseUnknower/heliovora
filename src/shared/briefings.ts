// The briefing videos (story and controls), one per language, made by Unknower. Streamed from a URL rather than
// shipped in the scene: a World holds 100 MB in all (36 MB for an ENS name) and nine videos won't fit beside the game.
// A language without one shows the controls panel instead.
import { Lang } from './i18n'

export const BRIEFING_VIDEOS: Partial<Record<Lang, string>> = {
  // en: 'https://…/hollow-star-briefing-en.mp4',
}
