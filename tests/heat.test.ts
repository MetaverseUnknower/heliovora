import { describe, expect, it } from 'vitest'
import { ARENA } from '../src/shared/arena'
import { brokenOf, burnLevel, heatDps, heatReach, tooCloseToStar } from '../src/shared/heat'

const at = (above: number) => ARENA.starR * 1.05 + above // distance from the star's centre, `above` its surface

describe('the star\'s heat (playtest: "i should start getting hurt if I\'m close to the sun depending on how much it\'s broken out")', () => {
  it('an unbroken star gives off no heat at all', () => {
    expect(heatDps(at(5), 0)).toBe(0)
  })
  it('the more it has broken out, the further its heat reaches and the harder it burns', () => {
    expect(heatReach(0.9)).toBeGreaterThan(heatReach(0.5))
    expect(heatDps(at(40), 0.9)).toBeGreaterThan(heatDps(at(40), 0.5))
    expect(heatDps(at(heatReach(0.5) + 1), 0.5)).toBe(0)
  })
  it('it burns harder the closer you get', () => {
    expect(heatDps(at(10), 0.7)).toBeGreaterThan(heatDps(at(60), 0.7))
  })
  it('stays survivable: under 15 hull a second even skimming a nearly-free star', () => {
    expect(heatDps(at(1), 1)).toBeLessThanOrEqual(15)
  })
})

describe('too close (playtest: "the Too close, pull away message needs to happen sooner")', () => {
  it('warns 60 m above the surface even coasting', () => {
    expect(tooCloseToStar(at(55), 0, 0)).toBe(true)
    expect(tooCloseToStar(at(80), 0, 0)).toBe(false)
  })
  it('warns earlier diving in fast: about three seconds out', () => {
    expect(tooCloseToStar(at(300), 110, 0)).toBe(true)
  })
  it('warns wherever its heat can reach you', () => {
    expect(tooCloseToStar(at(heatReach(0.8) - 5), 0, 0.8)).toBe(true)
  })
})

describe('brokenOf', () => {
  it('a scratched star is still sealed; it opens as it falls', () => {
    expect(brokenOf(0.97)).toBe(0)
    expect(brokenOf(0.5)).toBeGreaterThan(0.3)
    expect(brokenOf(0)).toBe(1)
  })
})

describe('burnLevel: how hard the cockpit shows and sounds the burn (pilot and copilot alike)', () => {
  it('nothing far out; full deep in the corona; rising with the heat', () => {
    expect(burnLevel(ARENA.starR * 6, 1)).toBe(0)
    expect(burnLevel(ARENA.coronaR, 0)).toBeCloseTo(1, 6)
    expect(burnLevel(at(10), 0.9)).toBeGreaterThan(burnLevel(at(40), 0.9))
    expect(burnLevel(at(10), 0.9)).toBeLessThanOrEqual(1)
  })
})
