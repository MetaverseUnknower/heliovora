import { describe, expect, it } from 'vitest'
import { CALLOUTS, CalloutIn, calloutStep, newCallouts } from '../src/shared/callouts'
import { CALLOUT_LENGTHS } from '../src/shared/calloutLengths'

const quiet: CalloutIn = {
  tendrilOnMe: false, inArc: false, held: false, wingmateHeld: false, tooClose: false, outOfBounds: false, firedOutOfRange: false,
  inRange: false, riftOpen: false, inhale: false, hull: 100, starHp: 1, down: false, flying: true, reserve: 3
}

/** Run frames of `inp` from `t` for `secs`, collecting what's said. */
function play(frames: [number, Partial<CalloutIn>][]) {
  let s = newCallouts()
  const said: [number, string][] = []
  for (const [t, p] of frames) {
    const r = calloutStep(s, { ...quiet, ...p }, t)
    s = r.state
    if (r.say) said.push([t, r.say])
  }
  return said
}

describe('cockpit callouts (playtest: "verbal callouts ... that sound like aeronautic warning systems")', () => {
  it('calls a danger once as it starts, not every frame it lasts', () => {
    const said = play([[0, {}], [0.1, { held: true }], [0.2, { held: true }], [0.3, { held: true }], [5, { held: true }]])
    expect(said).toEqual([[0.1, 'caught']])
  })
  it('calls it again when it comes back, once its cooldown has passed', () => {
    const said = play([[0, { held: true }], [1, {}], [2, { held: true }], [3, {}], [20, { held: true }]])
    expect(said.map((x) => x[1])).toEqual(['caught', 'caught'])
    expect(said[1][0]).toBe(20)
  })
  it('says one thing at a time: what starts together comes in order of urgency, a moment apart', () => {
    const frames: [number, Partial<CalloutIn>][] = [[0, {}]]
    // (not the rift: that's said at once or not at all, below)
    for (let t = 1; t < 10; t += 0.25) frames.push([t, { held: true, starHp: 0.2 }])
    const said = play(frames)
    expect(said.map((x) => x[1])).toEqual(['caught', 'starCritical'])
    // never over the top of the line before: it waits until that recording has finished
    expect(said[1][0] - said[0][0]).toBeGreaterThanOrEqual(CALLOUT_LENGTHS.caught)
  })
  it('drops a call that is no longer true by the time it could be said', () => {
    const said = play([[0, {}], [1, { held: true, inRange: true }], [1.2, { held: true }], [5, { held: true }]])
    expect(said.map((x) => x[1])).toEqual(['caught'])
  })
  it('calls hull damage and hull critical as the hull falls past them, once each', () => {
    const said = play([[0, { hull: 100 }], [1, { hull: 55 }], [2, { hull: 50 }], [6, { hull: 25 }], [7, { hull: 20 }]])
    expect(said.map((x) => x[1])).toEqual(['hullDamage', 'hullCritical'])
  })
  it('calls the star weakening once, and the rift each time it opens', () => {
    const said = play([[0, { starHp: 0.5 }], [1, { starHp: 0.2 }], [5, { starHp: 0.1, riftOpen: true }]])
    expect(said.map((x) => x[1])).toEqual(['starCritical', 'riftOpen'])
  })
  it('calls going down, then the relaunch, and the last spare when it was the last', () => {
    const said = play([[0, {}], [1, { down: true, flying: false }], [6, { flying: true, reserve: 0 }], [11, { flying: true, reserve: 0 }]])
    expect(said.map((x) => x[1])).toEqual(['down', 'relaunch', 'lastSpare'])
  })
  it('only calls out of range when you fire from too far away, and not every shot', () => {
    const said = play([[0, {}], [1, { firedOutOfRange: true }], [1.3, {}], [1.6, { firedOutOfRange: true }], [12, { firedOutOfRange: true }]])
    expect(said.map((x) => x[1])).toEqual(['outOfRange', 'outOfRange'])
  })
  it('says nothing while you are not flying (on the deck, watching)', () => {
    const said = play([[0, { flying: false }], [1, { flying: false, riftOpen: true, inRange: true }]])
    expect(said).toEqual([])
  })
  it('flying into a plasma arc: PLASMA, BREAK OFF, ahead of the corona warning (playtest: the arcs burn)', () => {
    const said = play([[0, {}], [0.5, { inArc: true, tooClose: true }], [0.6, { inArc: true, tooClose: true }]])
    expect(said[0][1]).toBe('plasma')
  })
  it('RIFT OPEN cuts off the tendril warning still being said (playtest: "always seems to happen late after the rift is about to close")', () => {
    // the tendril warning starts as it winds up (4.3 s long); it strikes and the rift opens 1.5 s later
    const said = play([[0, {}], [0.1, { tendrilOnMe: true }], [1.5, { riftOpen: true }], [1.6, { riftOpen: true }]])
    const rift = said.find((x) => x[1] === 'riftOpen')
    expect(rift).toBeDefined()
    expect(rift![0]).toBeLessThan(1.7)
  })
  it('but not "Caught!": that waits, and RIFT OPEN is dropped if it can\'t be said within a second', () => {
    const said = play([[0, {}], [0.1, { held: true }], [0.5, { held: true, riftOpen: true }], [2, { riftOpen: true }], [4.5, { riftOpen: true }], [5, { riftOpen: true }]])
    expect(said.map((x) => x[1])).toEqual(['caught'])
  })
  it('a tendril catching you still comes first', () => {
    const said = play([[0, {}], [0.5, { inArc: true, held: true }]])
    expect(said[0][1]).toBe('caught')
  })
  it('after you crash into the star, it never tells you to pull away: only that you are down', () => {
    // you were too close, then you hit it: the warning still in the air is dropped
    const said = play([[0, {}], [0.5, { tooClose: true }], [0.6, { tooClose: true, down: true, flying: false }], [4, { tooClose: true, down: true, flying: false }], [9, { tooClose: true, down: true, flying: false }]])
    expect(said.map((x) => x[1]).filter((k) => k !== 'down').slice(1)).toEqual([])
    expect(said.map((x) => x[1])).toContain('down')
    expect(said.filter((x) => x[1] === 'tooClose').every((x) => x[0] < 0.6)).toBe(true)
  })
  it('has a line for each, in order of urgency', () => {
    expect(CALLOUTS[0]).toBe('caught')
    expect(new Set(CALLOUTS).size).toBe(CALLOUTS.length)
  })
})

describe('the recordings', () => {
  it('every callout is recorded in every language', async () => {
    const fs = await import('fs')
    const { LANGS } = await import('../src/shared/i18n')
    for (const l of LANGS) for (const k of CALLOUTS) expect(fs.existsSync(`assets/sounds/vo/${l.code}/${k}.mp3`), `${l.code}/${k}`).toBe(true)
    for (const k of CALLOUTS) expect(CALLOUT_LENGTHS[k]).toBeGreaterThan(0.5)
  })
})
