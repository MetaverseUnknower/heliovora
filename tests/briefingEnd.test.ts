import { describe, expect, it } from 'vitest'
import { briefingOver, newBriefingWatch, watchBriefing } from '../src/shared/briefingEnd'

const NONE = 0, LOADING = 2, PLAYING = 4, BUFFERING = 5
describe('the briefing ends when its video does (playtest: "are you SURE the briefing video has to repeat? i think there\'s a loop option")', () => {
  it('is over the moment a video that played reports it\'s finished (the explorer\'s VS_NONE)', () => {
    let w = newBriefingWatch()
    w = watchBriefing(w, LOADING, 0)
    w = watchBriefing(w, PLAYING, 1000)
    expect(briefingOver(w, 30_000, 60)).toBe(false)
    w = watchBriefing(w, NONE, 61_000)
    expect(briefingOver(w, 61_000, 60)).toBe(true)
  })
  it('a slow start doesn\'t cut its end off: its running time counts from when it started playing', () => {
    let w = newBriefingWatch()
    w = watchBriefing(w, LOADING, 0)
    w = watchBriefing(w, BUFFERING, 500)
    w = watchBriefing(w, PLAYING, 8000) // eight seconds late
    expect(briefingOver(w, 8000 + 60_000, 60)).toBe(false)
  })
  it('still moves on if the explorer never says it finished, a few seconds after its running time', () => {
    let w = newBriefingWatch()
    w = watchBriefing(w, PLAYING, 1000)
    expect(briefingOver(w, 1000 + 64_500, 60)).toBe(true)
  })
  it('a "none" before it ever played is not the end', () => {
    const w = watchBriefing(newBriefingWatch(), NONE, 0)
    expect(briefingOver(w, 1000, 60)).toBe(false)
  })
})
