// When the briefing is over (pure). The explorer loops the video even with loop: false (playtest: "the briefing is
// looping endlessly again"; false is the field's default, so it likely isn't sent and the explorer's own looping
// applies), and it may send this player no video events at all. So it ends on time: half a second after its running
// time, counted from when it started playing if the explorer said so (a slow start keeps its ending), otherwise from
// when it was asked for. A finished (VS_NONE) or failed video ends it sooner.
const VS_NONE = 0
const VS_ERROR = 1
const VS_PLAYING = 4
export const END_MARGIN_S = 1 // past its running time, from the request: as it was before, ending before it starts over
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
/** Over: it finished, or failed ERROR_HOLD_S ago, or it has run its `seconds` and END_MARGIN_S from when it started
 *  playing (or, never heard to, from `requestedAt`). */
export const briefingOver = (w: BriefingWatch, now: number, seconds: number, requestedAt: number) =>
  w.ended ||
  (w.failedAt > 0 && now - w.failedAt > ERROR_HOLD_S * 1000) ||
  now - (w.playingAt || requestedAt) > (seconds + END_MARGIN_S) * 1000
