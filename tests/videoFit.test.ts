import { describe, expect, it } from 'vitest'
import { CAMERA_FOV, VIDEO_BOTTOM_PX, videoFrame, videoPlane } from '../src/shared/videoFit'

// the canvas in the explorer's virtual pixels (the same on a retina screen as on a normal one at that size)
const SCREENS: Record<string, [number, number]> = {
  'a 1080p monitor': [1920, 1080], 'a retina MacBook (1440 x 900 virtual)': [1440, 900], 'a 4K monitor at 150%': [2560, 1440],
  'an ultrawide': [3440, 1440], 'a small window': [1024, 640], 'a phone': [844, 390]
}
const D = 6

describe('the briefing video fits its place on every screen (playtest: "make sure the video shows up at the right size on retina screens and normal displays too")', () => {
  for (const [name, [cw, ch]] of Object.entries(SCREENS)) {
    it(name, () => {
      const f = videoFrame(cw, ch)
      // 16:9, on screen, clear of the buttons under it
      expect(f.w / f.h).toBeCloseTo(16 / 9, 3)
      expect(f.left).toBeGreaterThanOrEqual(0)
      expect(f.left + f.w).toBeLessThanOrEqual(cw)
      expect(f.top).toBeGreaterThanOrEqual(0)
      expect(f.top + f.h).toBeLessThanOrEqual(ch - VIDEO_BOTTOM_PX)
      // the panel in the world, seen through a CAMERA_FOV° camera, covers exactly that rectangle
      const p = videoPlane(cw, ch, D)
      const visH = 2 * D * Math.tan((CAMERA_FOV / 2) * Math.PI / 180)
      expect((p.h / visH) * ch).toBeCloseTo(f.h, 1)
      expect((p.w / visH) * ch).toBeCloseTo(f.w, 1)
      expect(ch / 2 - (p.up / visH) * ch).toBeCloseTo(f.top + f.h / 2, 1)
    })
  }
})
