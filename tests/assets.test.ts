import { existsSync, readdirSync, statSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'

const M = 'assets/models'
const NEW = ['star', 'star_shell', 'core_rim', 'core_eye', 'tendril', 'flare', 'fighter_0', 'fighter_1', 'fighter_2', 'fighter_3', 'fighter_4', 'fighter_turret', 'star_shell_dormant', 'star_shell_p2', 'star_shell_p3', 'dome']

describe('assets', () => {
  for (const n of NEW)
    it(`${n}.glb exists and is under 1.5 MB`, () => {
      const f = join(M, `${n}.glb`)
      expect(existsSync(f)).toBe(true)
      expect(statSync(f).size).toBeLessThan(1.5 * 1024 * 1024)
    })
  it('keeps every asset together under 60 MB', () => {
    let total = 0
    const walk = (d: string) => {
      for (const e of readdirSync(d, { withFileTypes: true })) {
        const p = join(d, e.name)
        if (e.isDirectory()) walk(p)
        else total += statSync(p).size
      }
    }
    walk('assets')
    expect(total).toBeLessThan(60 * 1024 * 1024)
  })
})
