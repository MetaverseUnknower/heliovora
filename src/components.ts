// The synced state the server publishes. Clients read it (src/client/me.ts) and never write it.
import { engine, Schemas } from '@dcl/sdk/ecs'
import { AUTH_SERVER_PEER_ID } from '@dcl/sdk/network/message-bus-sync'

/** The run: shape RunView, plus `clock` (the server's Date.now() when published) so clients can line up timers. */
export const RunState = engine.defineComponent('hollowstar::RunState', {
  phase: Schemas.String,
  phaseAt: Schemas.Number,
  countdownEnds: Schemas.Number,
  reserve: Schemas.Number,
  startedAt: Schemas.Number,
  endedAt: Schemas.Number,
  crewCount: Schemas.Number,
  clock: Schemas.Number
})

/** One per fighter (id 0–3): shape FighterView, with the pose flattened. */
export const FighterState = engine.defineComponent('hollowstar::FighterState', {
  id: Schemas.Number,
  pilot: Schemas.String,
  copilot: Schemas.String,
  hull: Schemas.Number,
  state: Schemas.String,
  downAt: Schemas.Number,
  launchAt: Schemas.Number,
  held: Schemas.Boolean,
  hasPose: Schemas.Boolean,
  x: Schemas.Number,
  y: Schemas.Number,
  z: Schemas.Number,
  yaw: Schemas.Number,
  pitch: Schemas.Number,
  bank: Schemas.Number,
  seq: Schemas.Number,
  t: Schemas.Number,
  jets: Schemas.Number // which thrusters are firing (jets.ts)
})

/** The star: shape BossView. */
export const BossState = engine.defineComponent('hollowstar::BossState', {
  hp: Schemas.Number,
  maxHp: Schemas.Number,
  phase: Schemas.Number,
  open: Schemas.Boolean,
  faceId: Schemas.Number,
  stirs: Schemas.Number, // shots taken asleep
  riftX: Schemas.Number, // where the rift opens on the sphere (boss.ts riftDir)
  riftY: Schemas.Number,
  riftZ: Schemas.Number,
  inhale: Schemas.Boolean,
  windups: Schemas.Array(
    Schemas.Map({ attack: Schemas.String, targetId: Schemas.Number, ax: Schemas.Number, ay: Schemas.Number, az: Schemas.Number, ms: Schemas.Number, at: Schemas.Number })
  ),
  grabs: Schemas.Array(Schemas.Number),
  dormant: Schemas.Boolean,
  shafts: Schemas.Array(Schemas.Map({ yaw0: Schemas.Number, pitch: Schemas.Number, rate: Schemas.Number, t0: Schemas.Number }))
})

RunState.validateBeforeChange((v) => v.senderAddress === AUTH_SERVER_PEER_ID)
FighterState.validateBeforeChange((v) => v.senderAddress === AUTH_SERVER_PEER_ID)
BossState.validateBeforeChange((v) => v.senderAddress === AUTH_SERVER_PEER_ID)
