// The player's settings on this client (shared/settings.ts): music and callout volume, the language. Applied from the
// server's welcome as you arrive; saved back to it a moment after you change them on the deck (SETTINGS panel, the
// language buttons).
import { engine } from '@dcl/sdk/ecs'
import { sanitizeSettings, Settings } from '../shared/settings'
import { hudState } from './hudState'
import { send } from './net'

let dirtyAt = 0
/** Something changed: saved a second later (one write for a run of clicks). */
export function settingsChanged() {
  dirtyAt = Date.now()
}
export function applySettings(s: Settings) {
  const v = sanitizeSettings(s)
  hudState.lang = v.lang
  hudState.musicLevel = v.music
  hudState.voiceLevel = v.voice
  hudState.invertY = v.invertY
}
export function setupSettings() {
  engine.addSystem(() => {
    if (!dirtyAt || Date.now() - dirtyAt < 1000) return
    dirtyAt = 0
    send({ kind: 'settings', settings: { lang: hudState.lang, music: hudState.musicLevel, voice: hudState.voiceLevel, invertY: hudState.invertY } })
  })
}
