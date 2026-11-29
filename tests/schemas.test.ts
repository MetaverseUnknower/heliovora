import { describe, expect, it } from 'vitest'
import { Schemas } from '@dcl/ecs'
import { ReadWriteByteBuffer } from '@dcl/ecs/dist/serialization/ByteBuffer'
import { POSE_MSG, TIME } from '../src/schemas'

const roundTrip = <T>(s: { serialize: (v: T, b: ReadWriteByteBuffer) => void; deserialize: (b: ReadWriteByteBuffer) => T }, v: T): T => {
  const b = new ReadWriteByteBuffer()
  s.serialize(v, b)
  return s.deserialize(new ReadWriteByteBuffer(b.toBinary()))
}
const now = 1764410000123 // a Date.now() from today

describe('times on the wire (playtest: "still not doing substantial damage when kamikazing": every dive read 10 m/s)', () => {
  it('Schemas.Number is a 32-bit float: a Date.now() is rounded to steps of about two minutes (why the server saw no speed)', () => {
    expect(Math.abs(roundTrip(Schemas.Number as never, now) - now)).toBeGreaterThan(100)
  })
  it('a time survives the trip to the millisecond', () => {
    expect(roundTrip(TIME as never, now)).toBe(now)
  })
  it('so does a position report\'s, and two 100 ms apart stay 100 ms apart', () => {
    const p = { x: 512.25, y: 160, z: 300, yaw: 10, pitch: 0, bank: 0, seq: 3005, t: now, jets: 0 }
    expect(roundTrip(POSE_MSG as never, p)).toEqual(p)
    const q = roundTrip(POSE_MSG as never, { ...p, t: now + 100 }) as typeof p
    expect(q.t - (roundTrip(POSE_MSG as never, p) as typeof p).t).toBe(100)
  })
})
