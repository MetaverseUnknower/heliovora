// The schemas that carry a time (a Date.now(), ~1.76e12 ms). Schemas.Number is a 32-bit float: at that size it rounds
// to steps of about two minutes, so two position reports 100 ms apart arrived with the same time, the server saw no
// speed, and every kamikaze counted as 10 m/s (playtest: "still not doing substantial damage when kamikazing").
// Times go as 64-bit floats, exact to the millisecond (tests/schemas.test.ts).
import { Schemas } from '@dcl/sdk/ecs'

export const TIME = Schemas.Double
/** A pilot's position report (messages.ts 'pose'). */
export const POSE_MSG = Schemas.Map({
  x: Schemas.Number, y: Schemas.Number, z: Schemas.Number, yaw: Schemas.Number, pitch: Schemas.Number,
  bank: Schemas.Number, seq: Schemas.Number, t: TIME, jets: Schemas.Number
})
