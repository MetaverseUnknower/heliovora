import { describe, expect, it } from 'vitest'
import { readdirSync, statSync } from 'fs'
import { join } from 'path'

// A World on a .dcl.eth name holds about 100 MB (the game deploys to heliovora.dcl.eth). The code (bin/index.js) is
// ~7 MB, so the assets keep under 85 MB: the next big addition (the briefings in eight more languages are ~9 MB each,
// the documentary ~400 MB) has to stream from a URL rather than ship in the scene.
const BUDGET_MB = 85

function size(dir: string): number {
  let total = 0
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    const s = statSync(p)
    total += s.isDirectory() ? size(p) : s.size
  }
  return total
}

describe('the deploy fits its World', () => {
  it(`ships under ${BUDGET_MB} MB of assets`, () => {
    const mb = size('assets') / 1e6
    expect(mb, `assets are ${mb.toFixed(1)} MB: stream the biggest from a URL instead`).toBeLessThan(BUDGET_MB)
  })
})
