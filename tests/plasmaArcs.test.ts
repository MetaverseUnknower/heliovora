import { describe, expect, it } from 'vitest'
import { ARC_MAX, arcHeight, arcPath, arcSpan, arcTarget, inArc } from '../src/shared/plasmaArcs'

describe('plasma arcs (playtest: "huge plasma arcs that arc out from the cracks in the dyson sphere as it breaks apart")', () => {
  it('none while the canopy is whole: asleep, or in phase 1', () => {
    expect(arcTarget({ dormant: true, phase: 1, hpFrac: 1, dying: false })).toBe(0)
    expect(arcTarget({ dormant: false, phase: 1, hpFrac: 0.8, dying: false })).toBe(0)
  })
  it('a few once it cracks, more as it breaks apart, the most as it bursts', () => {
    const p2 = arcTarget({ dormant: false, phase: 2, hpFrac: 0.6, dying: false })
    const p3 = arcTarget({ dormant: false, phase: 3, hpFrac: 0.15, dying: false })
    const burst = arcTarget({ dormant: false, phase: 3, hpFrac: 0, dying: true })
    expect(p2).toBeGreaterThanOrEqual(2)
    expect(p3).toBeGreaterThan(p2)
    expect(burst).toBeGreaterThan(p3)
    expect(burst).toBeLessThanOrEqual(ARC_MAX)
  })
  it('huge: tens of metres across, and bigger as it breaks', () => {
    expect(arcSpan(0.3, 0.5)).toBeGreaterThanOrEqual(15)
    expect(arcSpan(1, 0.5)).toBeGreaterThan(arcSpan(0.3, 0.5))
  })
  it('each one surges up, holds, and drains back down into the cracks', () => {
    expect(arcHeight(0, 5)).toBe(0)
    expect(arcHeight(0.6, 5)).toBeGreaterThan(0.5)
    expect(arcHeight(2.5, 5)).toBeGreaterThan(0.85)
    expect(arcHeight(4.8, 5)).toBeLessThan(0.3)
    expect(arcHeight(5, 5)).toBe(0)
  })
})

describe('the arc\'s shape (for burning whoever flies through it; playtest: "make the arcs burn you if you fly through them")', () => {
  it('runs foot to foot like the model (tools/blender/plasma.py): feet at x ±0.5 on the ground, peaking ~0.8 up', () => {
    const pts = arcPath(40)
    expect(pts[0].x).toBeCloseTo(-0.5, 1)
    expect(pts[pts.length - 1].x).toBeCloseTo(0.5, 1)
    expect(Math.max(...pts.map((p) => p.y))).toBeGreaterThan(0.7)
    expect(Math.max(...pts.map((p) => p.y))).toBeLessThan(0.95)
  })
  it('you burn inside it, not beside it: a margin of at least 3 m for the fighter', () => {
    const pts = arcPath(40).map((p) => ({ x: p.x * 30, y: p.y * 30, z: p.z * 30 })) // a 30 m loop, at the origin
    const top = pts[20]
    expect(inArc({ x: top.x, y: top.y + 2.5, z: top.z }, pts, 30)).toBe(true)
    expect(inArc({ x: top.x, y: top.y + 12, z: top.z }, pts, 30)).toBe(false)
    expect(inArc({ x: 0, y: 3, z: 0 }, pts, 30)).toBe(false) // under the loop, between its feet
  })
})

describe('the burn follows the arc you see (arcPath against plasma_arc.glb)', () => {
  it('every vertex of the model\'s white-hot core lies within its own thickness of the game\'s centre line', () => {
    const fs = require('fs')
    const b: Buffer = fs.readFileSync('assets/models/plasma_arc.glb')
    const n = b.readUInt32LE(12)
    const j = JSON.parse(b.subarray(20, 20 + n).toString())
    const bin = 20 + n + 8
    const core = j.meshes.find((m: { name: string }) => m.name === 'core')
    const a = j.accessors[core.primitives[0].attributes.POSITION]
    const v = j.bufferViews[a.bufferView]
    const off = bin + (v.byteOffset ?? 0) + (a.byteOffset ?? 0)
    const line = arcPath(200)
    let worst = 0
    for (let i = 0; i < a.count; i += 5) {
      const p = { x: b.readFloatLE(off + i * 12), y: b.readFloatLE(off + i * 12 + 4), z: b.readFloatLE(off + i * 12 + 8) }
      // nearest point on the line, sampled finely
      let best = Infinity
      for (const q of line) best = Math.min(best, Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z))
      worst = Math.max(worst, best)
    }
    expect(worst).toBeLessThan(0.035) // the core's radius is at most ~0.024 of the loop
  })
})
