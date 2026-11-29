import { describe, expect, it } from 'vitest'
import { carrierPose, carrierStep, carrierWanted, HOLD_S, insideHull, LEAVE_S, newCarrier, pushOutOfHull, RETURN_S } from '../src/shared/carrier'
import { BAY, HANGAR_SPOTS } from '../src/shared/formation'
import { ARENA } from '../src/shared/arena'

const MID = ARENA.sceneMax / 2

const run = (s = newCarrier(), wantHome: boolean, secs: number, dt = 0.05) => {
  for (let t = 0; t < secs; t += dt) s = carrierStep(s, wantHome, dt)
  return s
}

describe('the carrier hull', () => {
  it('is solid along the whole ship, not only the hangar', () => {
    expect(insideHull({ x: MID - 192, y: 20, z: 30 })).toBe(true) // the stern end
    expect(insideHull({ x: MID + 188, y: 20, z: 30 })).toBe(true) // the bow end
    expect(insideHull({ x: MID - 37, y: 60, z: 20 })).toBe(true) // the tower
  })
  it('leaves the space in front of it, and the relaunch spot, clear', () => {
    expect(insideHull({ x: MID, y: 20, z: 80 })).toBe(false)
    expect(insideHull({ x: HANGAR_SPOTS[0].x, y: 12, z: BAY.z + 14 })).toBe(false)
    expect(insideHull({ x: MID + 88, y: 90, z: 30 })).toBe(false) // high over the deck
  })
  it('pushes a fighter out through the nearest face', () => {
    const p = pushOutOfHull({ x: MID + 88, y: 20, z: 54 }) // just inside the north face
    expect(insideHull(p)).toBe(false)
    expect(p.z).toBeGreaterThan(54)
    expect(p.y).toBe(20)
    const q = pushOutOfHull({ x: MID + 88, y: 45, z: 20 }) // just under the upper deck's top
    expect(insideHull(q)).toBe(false)
    expect(q.y).toBeGreaterThan(45)
  })
})

describe('the carrier leaving', () => {
  it('stays home while anyone needs it', () => {
    const s = run(undefined, true, 30)
    expect(s.mode).toBe('home')
    expect(carrierPose(s)).toMatchObject({ dx: 0, squash: 1, visible: true, flash: 0 })
  })
  it('holds a moment after the squadron is out, then burns, pulls away and jumps', () => {
    expect(run(undefined, false, HOLD_S - 0.5).mode).toBe('home')
    const s = run(undefined, false, HOLD_S + 3)
    expect(s.mode).toBe('leaving')
    const p = carrierPose(s)
    expect(p.burn).toBeGreaterThan(0.9)
    expect(p.dx).toBeGreaterThan(0)
    const gone = run(undefined, false, HOLD_S + LEAVE_S + 1)
    expect(gone.mode).toBe('gone')
    expect(carrierPose(gone).visible).toBe(false)
  })
  it('never slides out of the scene (the explorer would cut it off)', () => {
    let s = newCarrier()
    let maxDx = 0
    for (let t = 0; t < HOLD_S + LEAVE_S + 2; t += 0.02) {
      s = carrierStep(s, false, 0.02)
      maxDx = Math.max(maxDx, carrierPose(s).dx)
    }
    expect(867 + maxDx).toBeLessThan(1020)
  })
  it('flashes as it jumps', () => {
    let s = newCarrier()
    let flash = 0
    for (let t = 0; t < HOLD_S + LEAVE_S + 1; t += 0.02) {
      s = carrierStep(s, false, 0.02)
      flash = Math.max(flash, carrierPose(s).flash)
    }
    expect(flash).toBeGreaterThan(0.9)
  })
  it('jumps back in when someone needs it (shot down), and is home again within two seconds', () => {
    let s = run(undefined, false, HOLD_S + LEAVE_S + 2)
    s = carrierStep(s, true, 0.05)
    expect(s.mode).toBe('arriving')
    expect(carrierPose(s).visible).toBe(true)
    s = run(s, true, 2)
    expect(s.mode).toBe('home')
    expect(carrierPose(s).dx).toBe(0)
  })
  it('then leaves again once the relaunched fighter is away', () => {
    let s = run(undefined, false, HOLD_S + LEAVE_S + 2)
    s = run(s, true, 5)
    s = run(s, false, HOLD_S + LEAVE_S + 1)
    expect(s.mode).toBe('gone')
  })
  it('finishes a jump it started, then comes straight back', () => {
    let s = run(undefined, false, HOLD_S + LEAVE_S - 0.3)
    expect(s.mode).toBe('leaving')
    s = run(s, true, 3)
    expect(s.mode).toBe('home')
  })
})

describe('who needs the carrier', () => {
  it('nobody out flying in the fight', () => {
    expect(carrierWanted('flying', 'fighting', 0)).toBe(false)
    expect(carrierWanted('down', 'fighting', 0)).toBe(true) // shot down: it comes back for you
    expect(carrierWanted(undefined, 'fighting', 0)).toBe(true) // on the deck: it never leaves
  })
  it('once the star is saved, it comes back for the squadron after the star has had its moment', () => {
    expect(carrierWanted('flying', 'won', 2)).toBe(false)
    expect(carrierWanted('flying', 'won', RETURN_S)).toBe(true)
    expect(RETURN_S).toBeLessThan(13) // with time to watch it arrive before the run ends (END_S 15)
  })
  it('stays put for anyone on the deck, whatever the run is doing', () => {
    for (const ph of ['waiting', 'countdown', 'launching', 'fighting', 'won', 'lost'] as const)
      expect(carrierWanted(undefined, ph, 1)).toBe(true)
  })
})
