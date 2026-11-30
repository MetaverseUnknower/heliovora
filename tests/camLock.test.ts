import { describe, expect, it } from 'vitest'
import { CAM_LOCK_LEAD_MS, camLockStep } from '../src/shared/camLock'

describe('taking the camera locks C first (shared/camLock.ts)', () => {
  it('the area goes on at once; the camera only once the lead has passed', () => {
    let r = camLockStep({ lockSince: 0 }, true, 1000)
    expect(r).toMatchObject({ area: true, camera: false })
    r = camLockStep(r.state, true, 1000 + CAM_LOCK_LEAD_MS - 1)
    expect(r.camera).toBe(false)
    r = camLockStep(r.state, true, 1000 + CAM_LOCK_LEAD_MS)
    expect(r).toMatchObject({ area: true, camera: true })
  })
  it('handing the camera back drops both at once, and the next take waits again', () => {
    let r = camLockStep({ lockSince: 1 }, true, 5000)
    expect(r.camera).toBe(true)
    r = camLockStep(r.state, false, 5001)
    expect(r).toMatchObject({ area: false, camera: false, state: { lockSince: 0 } })
    r = camLockStep(r.state, true, 6000)
    expect(r.camera).toBe(false)
  })
  it('holding the camera keeps it (asked again every frame)', () => {
    let r = camLockStep({ lockSince: 0 }, true, 0)
    for (let t = 0; t <= 2000; t += 16) r = camLockStep(r.state, true, t)
    expect(r).toMatchObject({ area: true, camera: true, state: { lockSince: 0 || r.state.lockSince } })
  })
})
