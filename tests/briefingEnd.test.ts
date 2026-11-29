import { describe, expect, it } from 'vitest'
import { briefingOver, ERROR_HOLD_S, newBriefingWatch, watchBriefing } from '../src/shared/briefingEnd'

const NONE = 0, LOADING = 2, PLAYING = 4, BUFFERING = 5
describe('the briefing ends when its video does (playtest: "are you SURE the briefing video has to repeat? i think there\'s a loop option")', () => {
  it('is over the moment a video that played reports it\'s finished (the explorer\'s VS_NONE)', () => {
    let w = newBriefingWatch()
    w = watchBriefing(w, LOADING, 0)
    w = watchBriefing(w, PLAYING, 1000)
    expect(briefingOver(w, 30_000, 60, 0)).toBe(false)
    w = watchBriefing(w, NONE, 61_000)
    expect(briefingOver(w, 61_000, 60, 0)).toBe(true)
  })
  it('a slow start doesn\'t cut its end off: its running time counts from when it started playing', () => {
    let w = newBriefingWatch()
    w = watchBriefing(w, LOADING, 0)
    w = watchBriefing(w, BUFFERING, 500)
    w = watchBriefing(w, PLAYING, 8000) // eight seconds late
    expect(briefingOver(w, 8000 + 60_000, 60, 0)).toBe(false)
  })
  it('still moves on if the explorer never says it finished, a few seconds after its running time', () => {
    let w = newBriefingWatch()
    w = watchBriefing(w, PLAYING, 1000)
    expect(briefingOver(w, 1000 + 64_500, 60, 0)).toBe(true)
  })
  it('a "none" before it ever played is not the end', () => {
    const w = watchBriefing(newBriefingWatch(), NONE, 0)
    expect(briefingOver(w, 1000, 60, 0)).toBe(false)
  })
})

describe('a briefing video that fails to load (playtest: first visits should go language, briefing, carrier)', () => {
  it('moves on a few seconds after the explorer reports an error, not a minute and more later', () => {
    let w = watchBriefing(newBriefingWatch(), 2, 0) // loading
    w = watchBriefing(w, 1, 2000) // VS_ERROR
    expect(briefingOver(w, 2000 + 1000, 60, 0)).toBe(false) // long enough to read why
    expect(briefingOver(w, 2000 + ERROR_HOLD_S * 1000 + 1, 60, 0)).toBe(true)
  })
})

describe('the explorer loops it anyway (playtest: "the briefing is looping endlessly again")', () => {
  it('with no events from the explorer at all, it ends a second after its running time from when it was asked for', () => {
    const w = newBriefingWatch()
    expect(briefingOver(w, 60_000, 60, 0)).toBe(false)
    expect(briefingOver(w, 61_100, 60, 0)).toBe(true) // before it starts over
  })
  it('once it is known to be playing, from then (a slow start keeps its ending)', () => {
    const w = watchBriefing(newBriefingWatch(), 4, 8000)
    expect(briefingOver(w, 60_600, 60, 0)).toBe(false)
    expect(briefingOver(w, 69_100, 60, 0)).toBe(true)
  })
})
