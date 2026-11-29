import { Schemas } from '@dcl/sdk/ecs'
import { registerMessages } from '@dcl/sdk/network'
import { POSE_MSG } from './schemas'

export const Messages = {
  // client → server
  board: Schemas.Map({ fighter: Schemas.Number, seat: Schemas.String }),
  leave: Schemas.Map({ v: Schemas.Number }),
  swap: Schemas.Map({ v: Schemas.Number }),
  hello: Schemas.Map({ v: Schemas.Number }), // send me my saved records (shared/hello.ts) // ask to swap seats with your crewmate (run.ts swap)
  settings: Schemas.Map({ lang: Schemas.String, music: Schemas.Number, voice: Schemas.Number, invertY: Schemas.Boolean }),
  pose: POSE_MSG, // its time a 64-bit float (schemas.ts)
  rolled: Schemas.Map({ v: Schemas.Number }),
  hit: Schemas.Map({ target: Schemas.String, tendril: Schemas.Number, fx: Schemas.Number, fy: Schemas.Number, fz: Schemas.Number }),
  hurt: Schemas.Map({ amount: Schemas.Number, cause: Schemas.String, hasAt: Schemas.Boolean, ax: Schemas.Number, ay: Schemas.Number, az: Schemas.Number }), // at: a star crash's impact point
  // server → client
  ev: Schemas.Map({ json: Schemas.String })
}

export const room = registerMessages(Messages)
