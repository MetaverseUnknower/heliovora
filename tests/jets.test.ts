import { describe, expect, it } from 'vitest'
import { jetLevels } from '../src/shared/jets'

const idle = { thrust: 0, strafe: 0, lift: 0, roll: 0, boost: false }

describe('jetLevels (visible thrusters fire opposite the way you push)', () => {
  it('fires nothing when nothing is pushed', () => {
    expect(Object.values(jetLevels(idle)).every((v) => v === 0)).toBe(true)
  })
  it('forward fires the main engines, much bigger on boost; reverse fires the nose jets', () => {
    expect(jetLevels({ ...idle, thrust: 1 }).main).toBe(1)
    expect(jetLevels({ ...idle, thrust: 1, boost: true }).main).toBeGreaterThan(2)
    expect(jetLevels({ ...idle, boost: true }).main).toBeGreaterThan(1) // boost alone still burns
    expect(jetLevels({ ...idle, thrust: -1 }).retro).toBe(1)
    expect(jetLevels({ ...idle, thrust: -1 }).main).toBe(0)
  })
  it('strafing right fires the left side\'s jets, and left the right side\'s', () => {
    expect(jetLevels({ ...idle, strafe: 1 }).port).toBe(1)
    expect(jetLevels({ ...idle, strafe: 1 }).starboard).toBe(0)
    expect(jetLevels({ ...idle, strafe: -1 }).starboard).toBe(1)
  })
  it('climbing fires the belly jets, diving the roof jets', () => {
    expect(jetLevels({ ...idle, lift: 1 }).belly).toBe(1)
    expect(jetLevels({ ...idle, lift: -1 }).roof).toBe(1)
  })
  it('rolling fires the wingtip jets that turn it', () => {
    expect(jetLevels({ ...idle, roll: 1 }).rollRight).toBe(1)
    expect(jetLevels({ ...idle, roll: -1 }).rollLeft).toBe(1)
  })
})
