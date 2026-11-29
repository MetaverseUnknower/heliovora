// When the briefing is over (pure; playtest: "are you SURE the briefing video has to repeat? i think there's a loop
// option"). The explorer honours loop: false and reports a finished video as VS_NONE (unity-explorer
// MediaPlayerComponent: IsFinished → VsNone), so it ends when its video does. It used to end on a timer from when it
// was asked to play, on the belief that the explorer looped it anyway: a slow start cut its ending off. The timer
// stays as a backstop, from when it started playing, with a few seconds' grace.
const VS_NONE = 0
const VS_ERROR = 1
const VS_PLAYING = 4
export const BACKSTOP_S = 4
/** A video that fails: its note shows this long, then on to the carrier (BRIEFING on the deck tries again). */
export const ERROR_HOLD_S = 3

export type BriefingWatch = { playingAt: number; ended: boolean; failedAt: number }
export const newBriefingWatch = (): BriefingWatch => ({ playingAt: 0, ended: false, failedAt: 0 })

/** The explorer reported `state` (VideoState) at `now` (ms). */
export function watchBriefing(w: BriefingWatch, state: number, now: number): BriefingWatch {
  if (state === VS_PLAYING && !w.playingAt) return { ...w, playingAt: now }
  if (state === VS_NONE && w.playingAt) return { ...w, ended: true }
  if (state === VS_ERROR && !w.failedAt) return { ...w, failedAt: now }
  return w
}
/** Over: it played and finished, or it has been playing its running time (`seconds`) and BACKSTOP_S more. */
export const briefingOver = (w: BriefingWatch, now: number, seconds: number) =>
  w.ended || (w.playingAt > 0 && now - w.playingAt > (seconds + BACKSTOP_S) * 1000) || (w.failedAt > 0 && now - w.failedAt > ERROR_HOLD_S * 1000)
