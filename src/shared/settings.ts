// A player's settings (pure; playtest: "make the music a lil bit louder during the fight, the ship callouts can be a
// little quieter. but maybe we can add persistent settings for this and the language that people can set on the
// carrier"). Kept per wallet in the server's Storage, set from the deck's SETTINGS panel and its language buttons.
import { Lang, LANGS } from './i18n'

// music, voice: levels 0..10; invertY: the mouse flies like a flight stick, pull back to climb (playtest: "a toggle into
// settings that lets people change the inverted up and down with the mouse")
export type Settings = { lang: Lang; music: number; voice: number; invertY: boolean }
export const DEFAULT_SETTINGS: Settings = { lang: 'en', music: 6, voice: 6, invertY: true }
const MID = 6

/** Whatever came from storage or a client, made sane: a known language, whole levels 0..10. */
export function sanitizeSettings(raw: unknown): Settings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const level = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(10, Math.round(v))) : d)
  const lang = LANGS.some((l) => l.code === r.lang) ? (r.lang as Lang) : DEFAULT_SETTINGS.lang
  const invertY = typeof r.invertY === 'boolean' ? r.invertY : DEFAULT_SETTINGS.invertY
  return { lang, music: level(r.music, DEFAULT_SETTINGS.music), voice: level(r.voice, DEFAULT_SETTINGS.voice), invertY }
}

/** A music track's volume at this level (6 plays it at its own volume), never past full. */
export const musicVolume = (base: number, level: number) => Math.min(1, (base * level) / MID)
/** The cockpit voice's volume at this level: 0.75 at the default (it was 1: "the ship callouts can be a little
 *  quieter"), never past full. */
export const voiceVolume = (level: number) => Math.min(1, (0.75 * level) / MID)

/** The mouse's move down the screen (px) as pitch input: a climb when inverted (a flight stick), a dive when not. */
export const pitchFromMouse = (mouseDy: number, invertY: boolean) => (invertY ? mouseDy : -mouseDy)
