import { Schemas } from '@dcl/sdk/ecs'
import { registerMessages } from '@dcl/sdk/network'

export const Messages = {
  // client → server
  board: Schemas.Map({ fighter: Schemas.Number, seat: Schemas.String }),
  leave: Schemas.Map({ v: Schemas.Number }),
  settings: Schemas.Map({ lang: Schemas.String, music: Schemas.Number, voice: Schemas.Number }),
  pose: Schemas.Map({
    x: Schemas.Number, y: Schemas.Number, z: Schemas.Number, yaw: Schemas.Number, pitch: Schemas.Number,
    bank: Schemas.Number, seq: Schemas.Number, t: Schemas.Number, jets: Schemas.Number
  }),
  rolled: Schemas.Map({ v: Schemas.Number }),
  hit: Schemas.Map({ target: Schemas.String, tendril: Schemas.Number, fx: Schemas.Number, fy: Schemas.Number, fz: Schemas.Number }),
  hurt: Schemas.Map({ amount: Schemas.Number, cause: Schemas.String, hasAt: Schemas.Boolean, ax: Schemas.Number, ay: Schemas.Number, az: Schemas.Number }), // at: a star crash's impact point
  // server → client
  ev: Schemas.Map({ json: Schemas.String })
}

export const room = registerMessages(Messages)
