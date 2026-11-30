import { Achievement } from '../shared/achievements'
import { Fastest } from '../shared/leaderboard'
import { JetLevels } from '../shared/jets'
import { Lang } from '../shared/i18n'
// What the HUD shows, written by the pilot, copilot, hangar and launch code each frame.
export const hudState = {
  phone: false,
  practicing: false, // in the practice flight (practice.ts): the phone's flying buttons there too
  mode: 'none' as 'none' | 'pilot' | 'copilot' | 'hangar' | 'watch' | 'splash',
  video: false, // a briefing video is playing (the music steps aside)
  hull: 100,
  burn: 0,
  achievements: [] as Achievement[], // yours (records.ts)
  records: { fastest: [] as Fastest, wins: [] as { name: string; n: number }[] },
  mine: { wins: 0, best: 0 },
  toasts: [] as { id: Achievement; who: string; mine: boolean; chimed: boolean }[], // achievement cards waiting to show, the first showing
  toastAt: 0, // when the first one went up // your own record (records.ts)
  boarding: false, // running for your ship in the scramble: the pads don't count it as stepping off
  musicLevel: 6, // the player's settings (shared/settings.ts), 0..10
  voiceLevel: 6,
  settingsOpen: false,
  invertY: false, // aim like a flight stick, pull back to climb (SETTINGS, INVERTED AIM; shared/settings.ts)
  langOpen: false, // the deck bar's LANGUAGE panel
  controlsOpen: false, // the deck bar's CONTROLS panel
  leaveHold: 0, // 0..1 through the hold-Ctrl-to-leave (the countdown banner)
  videoState: -1, // the briefing video's state as the explorer reports it (VideoState; -1 none yet)
  inArc: false, // my fighter is inside a plasma arc (pilot or copilot): the cockpit calls it
  turning: 0, // 0..1: how hard the ship is being turned (yaw / pitch): the attitude jets' sound
  jets: null as JetLevels | null, // the thrusters firing on my ship (their sounds); null when not flying // 0..1: how deep in the corona's glow you are (the burn sound)
  boost: 1,
  rollReady: 1,
  reserve: 0,
  bossHp: 1,
  bossPhase: 1,
  bossAwake: false,
  worldSaved: false,
  warn: '',
  lang: 'en' as Lang, // picked on the deck (shared/i18n.ts)
  cardKey: '' as '' | 'phoneCard' | 'arrival', // a card shown in the current language (re-read each frame)
  seated: false, // aboard a fighter (hides the controls panel on the deck)
  range: { inRange: false, text: '' }, // the readout under the crosshair (shared/range.ts)
  warnTone: 'warn' as 'none' | 'danger' | 'warn' | 'go',
  // what's under the crosshair: a shot would land in the open rift, on the star, or nothing in reach
  aim: 'none' as 'rift' | 'star' | 'none',
  held: false,
  card: '' as string, // a centred card: objective, result
  cardUntil: 0,
  banner: '' as string, // a small line under the reticle (countdown, "HIT", ...)
  bannerUntil: 0,
  speed: 0, // m/s, your fighter's (pilot.ts): the readout over the range; a kamikaze hurts the star by it
  voiceUntil: 0, // the cockpit voice is speaking until then (ms): the music ducks under it
  // what the flying code sees for the cockpit callouts (callouts.ts); the rest comes from the server's view
  voice: { tendrilOnMe: false, tooClose: false, outOfBounds: false, inRange: false, firedOutOfRange: false },
  cursorFree: false, // desktop, the cursor not locked: the mouse doesn't steer (input.ts), so the HUD says so
  bannerIcon: '' as string, // an icon beside it (assets/images/icons): 'radio' for the carrier on the radio
  glare: 0, // 0..1 white wash from looking into the light
  blindUntil: 0,
  blindMs: 1,
  hitFlashUntil: 0,
  // the radar: blips relative to my heading, -1..1 across the dish
  radar: [] as { x: number; y: number; kind: 'star' | 'mate' | 'threat' | 'home' | 'world'; above: number }[]
}
