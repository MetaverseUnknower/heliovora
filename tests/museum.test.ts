import { describe, expect, it } from 'vitest'
import { onDeck } from '../src/shared/formation'
import { MUSEUM, inMuseum, slidePlaces } from '../src/shared/museum'
import { MUSEUM_SLIDES } from '../src/shared/museumSlides'

describe('the Xenobotany Archive (playtest: "a museum with a map of the Heliovora outbreak ... the documentary ... exhibits")', () => {
  it('hangs every one of the 40 slides, each once, inside the room', () => {
    const places = slidePlaces()
    expect(places.length).toBe(MUSEUM_SLIDES.length)
    expect(new Set(places.map((p) => p.slide)).size).toBe(40)
    for (const p of places) {
      expect(p.x).toBeGreaterThan(MUSEUM.x0 + 1)
      expect(p.x).toBeLessThan(MUSEUM.x1 - 1)
      expect(p.z).toBeGreaterThanOrEqual(MUSEUM.z0)
      expect(p.z).toBeLessThanOrEqual(MUSEUM.z1)
    }
  })
  it('no two slides overlap on the same wall', () => {
    const places = slidePlaces()
    for (const a of places)
      for (const b of places)
        if (a !== b && Math.abs(a.z - b.z) < 0.1) expect(Math.abs(a.x - b.x)).toBeGreaterThanOrEqual(a.w + 0.3)
  })
  it('walks the chapters in order: each next slide is near the last (the serpentine)', () => {
    const places = [...slidePlaces()].sort((a, b) => a.slide - b.slide)
    for (let i = 1; i < places.length; i++) {
      const a = places[i - 1], b = places[i]
      expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(30) // the turns round an exhibit wall's end are the longest
    }
  })
  it('every wall reads left to right, in order (playtest frames: some ran backwards)', () => {
    // facing a slide (yaw 0 faces -z: you look +z, +x on your right; yaw 180: you look -z, -x on your right), the next one
    // on the same wall is to your right
    const places = [...slidePlaces()].sort((a, b) => a.slide - b.slide)
    for (let i = 1; i < places.length; i++) {
      const a = places[i - 1], b = places[i]
      if (Math.abs(a.z - b.z) > 0.1) continue
      const right = a.yaw === 0 ? 1 : -1
      expect(Math.sign(b.x - a.x)).toBe(right)
    }
  })
  it('counts the museum and its passage as aboard: nobody wandering it is sent back to the deck', () => {
    expect(inMuseum({ x: 575, y: 0.1, z: 26 })).toBe(true)
    expect(onDeck({ x: 575, y: 0.1, z: 26 })).toBe(true)
    expect(onDeck({ x: 549, y: 0.1, z: 17 })).toBe(true) // in the passage
    expect(onDeck({ x: 575, y: 0.1, z: 80 })).toBe(false)
  })
})
