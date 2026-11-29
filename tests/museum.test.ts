import { describe, expect, it } from 'vitest'
import { onDeck } from '../src/shared/formation'
import { MUSEUM, SHOWCASE, inMuseum, slidePlaces, speciesPlaces } from '../src/shared/museum'
import { SHOWCASE_SPECIES } from '../src/shared/speciesShowcase'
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
    expect(inMuseum({ x: MUSEUM.x0 + 23, y: 0.1, z: 26 })).toBe(true)
    expect(onDeck({ x: MUSEUM.x0 + 23, y: 0.1, z: 26 })).toBe(true)
    expect(onDeck({ x: MUSEUM.x0 - 3, y: 0.1, z: 17 })).toBe(true) // in the passage
    expect(onDeck({ x: MUSEUM.x0 + 23, y: 0.1, z: 80 })).toBe(false)
  })
})

describe('the Species Showcase (playtest: "another xenobotany archive at the other end of the hangar ... a showcase of random discovered species in the Galaxy Gardeners game")', () => {
  it('hangs every discovered species in the snapshot, inside the west room, none overlapping', () => {
    const places = speciesPlaces()
    expect(places.length).toBe(SHOWCASE_SPECIES.length)
    for (const p of places) {
      expect(p.x).toBeGreaterThan(SHOWCASE.x0 + 1)
      expect(p.x).toBeLessThan(SHOWCASE.x1 - 1)
    }
    for (const a of places) for (const b of places) if (a !== b && Math.abs(a.z - b.z) < 0.1) expect(Math.abs(a.x - b.x)).toBeGreaterThanOrEqual(a.w + 0.3)
  })
  it('counts the showcase and its passage as aboard', () => {
    expect(onDeck({ x: SHOWCASE.x0 + 23, y: 0.1, z: 26 })).toBe(true)
    expect(onDeck({ x: SHOWCASE.x1 + 3, y: 0.1, z: 17 })).toBe(true)
  })
})

describe('the documentary streams from Galaxy Gardeners\' media storage', () => {
  it('every cut is https from the host scene.json allows, each language its own, and one without a cut plays the English', async () => {
    const { DOCUMENTARIES, documentaryFor, MEDIA_HOST } = await import('../src/shared/briefings')
    const scene = JSON.parse(require('fs').readFileSync('scene.json', 'utf8'))
    expect(scene.allowedMediaHostnames).toContain(MEDIA_HOST)
    expect(scene.requiredPermissions).toContain('ALLOW_MEDIA_HOSTNAMES')
    for (const url of Object.values(DOCUMENTARIES)) expect(url).toMatch(new RegExp(`^https://${MEDIA_HOST.replace(/\./g, '\\.')}/heliovora/`))
    // the translated briefings stream from the same place (the explorer matches the host exactly: unity-explorer
    // SceneData.IsUrlDomainAllowed); the English ships in the scene
    const { BRIEFING_VIDEOS } = await import('../src/shared/briefings')
    for (const url of Object.values(BRIEFING_VIDEOS))
      if (!url!.startsWith('assets/')) expect(new URL(url!).host).toBe(MEDIA_HOST)
    expect(documentaryFor('ko')).toMatch(/heliovora_ko_/)
    expect(documentaryFor('xx' as never)).toBe(DOCUMENTARIES.en) // a language without a cut plays the English
  })
})

describe('scene.json asks for what the explorer enforces (unity-explorer RestrictedJsApiPermissionsProvider)', () => {
  it('OPEN_EXTERNAL_LINK, for the showcase\'s links (openExternalUrl is refused without it, outside the preview)', () => {
    const fs = require('fs')
    const scene = JSON.parse(fs.readFileSync('scene.json', 'utf8'))
    const src = ['src/client/showcase.ts'].map((f) => fs.readFileSync(f, 'utf8')).join('\n')
    if (src.includes('openExternalUrl')) expect(scene.requiredPermissions).toContain('OPEN_EXTERNAL_LINK')
  })
})

describe('every briefing has its running time (the screen moves on to the carrier when it ends)', () => {
  it('one per briefing video, a sensible length', async () => {
    const { BRIEFING_SECONDS, BRIEFING_VIDEOS } = await import('../src/shared/briefings')
    for (const lang of Object.keys(BRIEFING_VIDEOS)) {
      const s = (BRIEFING_SECONDS as Record<string, number>)[lang]
      expect(s).toBeGreaterThan(30)
      expect(s).toBeLessThan(120)
    }
  })
})
