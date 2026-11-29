// Free flight in six degrees of freedom (pure), with momentum and the star's gravity (playtest, Nov 28: "slingshot
// around the star using its gravity, point the ship using the mouse, A and D as rotation, W and S as acceleration and
// reverse, Shift as down and Space as up").
//
// The ship has its own frame: `fwd` (the nose) and `up` (its roof); right = up × fwd. The mouse yaws and pitches it
// about its own axes, A / D roll it about its nose. Thrust accelerates it along those axes: W / S forward and back,
// Space / Shift up and down, boost harder forward. Its velocity is its own: pointing isn't moving, it coasts, and
// light drag bleeds speed slowly. A governor stops the engines adding speed past CRUISE (BOOST while boosting), but
// gravity can take it past both: dive past the star and it flings you out faster. Gravity is capped so that deep in
// the well cruise thrust can't climb out but a boost always can. 1 dodges (a sideways kick and a roll); 2 flips the
// nose end over end and keeps the momentum (flip and burn). The arena's edge pushes back; the star, the garden world
// and the carrier's roof are solid.
import { ARENA, PLANET } from './arena'
import { pushOutOfHull } from './carrier'
import { BoostTank, newTank, stepTank } from './boost'
import {
  BOOST, BOOST_THRUST, CRUISE, DODGE_IMPULSE, DRAG, EDGE_SOFT, GRAV_CAP, GRAV_GM, GRAV_INHALE_CAP, LIFT_THRUST,
  REVERSE, STRAFE_THRUST, ROLL_COOLDOWN, ROLL_RATE, ROLL_TIME, THRUST, TURN_RATE, UTURN_TIME, VMAX
} from './tuning'
import { add, clamp, cross, dot, len, norm, scale, sub, Vec3 } from './vec'

/** yaw / pitch / roll: -1..1 of the full rate (yaw right, nose up, roll right are positive); thrust: W = 1, S = -1;
 *  lift: Space = 1, Shift = -1; strafe: D = 1, A = -1. */
export type FlightInput = {
  yaw: number
  pitch: number
  roll: number
  thrust: number
  lift: number
  strafe: number // D = 1, A = -1
  boost: boolean
  dodge: 'left' | 'right' | null
  uTurn: boolean
}
export type Flight = {
  pos: Vec3
  vel: Vec3
  fwd: Vec3
  up: Vec3
  yaw: number // derived from fwd/up, for the network and the renderer: degrees, 0 = +z, 90 = +x
  pitch: number // nose up positive
  bank: number // positive = right wing down
  speed: number
  tank: BoostTank
  rollT: number // seconds of dodge roll left
  rollDir: number
  rollCooldown: number
  uTurnT: number // seconds of U-turn left
}
/** gravity: the star's pull ×1, ×3 while it inhales, 0 when it shouldn't pull; steer scales the turn rates (0.2 while
 *  held); drag is a tow velocity (a tendril's); speedCap (held) slows it hard. */
/** `carrierGone`: the carrier has jumped away (shared/carrier.ts), so its hull isn't there to hit. */
/** `dragScale`: 0 lets a coasting ship keep its speed (practice holds its starting orbit until you take the controls).
 *  A body besides the star (practice's planet): it pulls (gm, capped like the star) and it's solid (radius r). */
export type Body = { c: Vec3; r: number; gm: number }
export type FlightEnv = { gravity: number; steer: number; drag: Vec3; speedCap?: number; carrierGone?: boolean; bodies?: Body[]; dragScale?: number
  /** this fighter's quiet trait (fighterTraits.ts): its governors and its boost tank */
  traits?: { cruise: number; boostSpeed: number; tank: number } }

const RAD = Math.PI / 180
const wrap = (deg: number) => ((deg % 360) + 360) % 360
/** The signed shortest turn from a to b, in degrees. */
export const turnTo = (a: number, b: number) => ((((b - a) % 360) + 540) % 360) - 180

export function forward(yaw: number, pitch: number): Vec3 {
  const cp = Math.cos(pitch * RAD)
  return { x: Math.sin(yaw * RAD) * cp, y: Math.sin(pitch * RAD), z: Math.cos(yaw * RAD) * cp }
}
export const rightOf = (yaw: number): Vec3 => ({ x: Math.cos(yaw * RAD), y: 0, z: -Math.sin(yaw * RAD) })

/** The ship's frame from yaw, pitch and bank (the same convention the renderer uses). */
export function basisOf(yaw: number, pitch: number, bank: number): { fwd: Vec3; up: Vec3 } {
  const fwd = forward(yaw, pitch)
  const r0 = rightOf(yaw)
  const u0 = cross(fwd, r0)
  return { fwd, up: add(scale(u0, Math.cos(bank * RAD)), scale(r0, Math.sin(bank * RAD))) }
}
/** yaw, pitch and bank from the ship's frame (basisOf rebuilds the same frame from them). */
export function eulerOf(fwd: Vec3, up: Vec3): { yaw: number; pitch: number; bank: number } {
  const yaw = Math.abs(fwd.x) + Math.abs(fwd.z) < 1e-9 ? 0 : wrap(Math.atan2(fwd.x, fwd.z) / RAD)
  const pitch = Math.asin(clamp(fwd.y, -1, 1)) / RAD
  const r0 = rightOf(yaw)
  const u0 = cross(fwd, r0)
  return { yaw, pitch, bank: Math.atan2(dot(up, r0), dot(up, u0)) / RAD }
}
const rightIn = (f: { fwd: Vec3; up: Vec3 }) => cross(f.up, f.fwd)

export function newFlight(pos: Vec3, yaw: number, speed = CRUISE): Flight {
  const { fwd, up } = basisOf(yaw, 0, 0)
  return {
    pos, vel: scale(fwd, speed), fwd, up, yaw: wrap(yaw), pitch: 0, bank: 0, speed, tank: newTank(),
    rollT: 0, rollDir: 0, rollCooldown: 0, uTurnT: 0
  }
}

export const rolling = (f: Flight) => f.rollT > 1e-6

/** The star's gravity as an acceleration (m/s²): GRAV_GM / r², capped at GRAV_CAP (GRAV_INHALE_CAP while inhaling),
 *  `mult` 1 normally, 3 while it inhales, 0 for none. */
export function gravityAt(pos: Vec3, mult: number): Vec3 {
  if (mult <= 0) return { x: 0, y: 0, z: 0 }
  const to = sub(ARENA.center, pos)
  const d = Math.max(1, len(to))
  const g = Math.min(mult > 1 ? GRAV_INHALE_CAP : GRAV_CAP, (GRAV_GM * mult) / (d * d))
  return scale(to, g / d)
}

/** How far into the edge zone a point is: o 0..1 past radius − EDGE_SOFT, and up/down near the ceiling and floor. */
function edge(pos: Vec3) {
  const d = len(sub(pos, ARENA.center))
  const o = clamp((d - (ARENA.radius - EDGE_SOFT)) / EDGE_SOFT, 0, 1)
  const up = clamp((ARENA.floorY + EDGE_SOFT - pos.y) / EDGE_SOFT, 0, 1)
  const down = clamp((pos.y - (ARENA.ceilY - EDGE_SOFT)) / EDGE_SOFT, 0, 1)
  return { o, up, down }
}

/** The push back from the edge (an acceleration), and whether to warn the pilot. */
export function boundary(pos: Vec3): { push: Vec3; warn: boolean } {
  const { o, up, down } = edge(pos)
  const home = scale(norm(sub(ARENA.center, pos)), 40 * o)
  return { push: add(home, { x: 0, y: 40 * (up - down), z: 0 }), warn: o > 0 || up > 0 || down > 0 }
}

/** Up against the star itself (contain() stops you at its surface): flying into it destroys you (run.ts 'star'). */
export const touchesStar = (p: Vec3) => len(sub(p, ARENA.center)) <= ARENA.starR * 1.05 + 0.5

/** The hard wall: never more than radius + 6 from the centre, never 3 m past the ceiling or floor. */
function contain(p: Vec3, carrierGone = false): Vec3 {
  const off = sub(p, ARENA.center)
  const d = len(off)
  const max = ARENA.radius + 6
  // the star is solid: skim its corona, but nobody flies inside it
  const min = ARENA.starR * 1.05
  const out = d > 1e-6 ? scale(off, 1 / d) : { x: 0, y: 0, z: -1 }
  let q = d > max ? add(ARENA.center, scale(out, max)) : d < min ? add(ARENA.center, scale(out, min)) : p
  // the garden world is solid too
  const po = sub(q, PLANET.c)
  const pd = len(po)
  if (pd < PLANET.r * 1.05) q = add(PLANET.c, scale(pd > 1e-6 ? scale(po, 1 / pd) : { x: 0, y: 1, z: 0 }, PLANET.r * 1.05))
  q = { x: q.x, y: clamp(q.y, ARENA.floorY - 3, ARENA.ceilY + 3), z: q.z }
  // the carrier: its whole hull is solid (nobody flies into its hangar, or through it)
  return carrierGone ? q : pushOutOfHull(q)
}

const smooth = (u: number) => u * u * (3 - 2 * u)
/** How much of a U-turn is the pull up and over; the rest is the half roll. */
const COBRA_PITCH = 0.55
/** v turned by `deg` toward `toward` (both unit and perpendicular). */
const turn = (v: Vec3, toward: Vec3, deg: number) => add(scale(v, Math.cos(deg * RAD)), scale(toward, Math.sin(deg * RAD)))

export function stepFlight(f: Flight, i: FlightInput, env: FlightEnv, dt: number): Flight {
  let { fwd, up, vel, rollT, rollDir, rollCooldown, uTurnT } = f
  rollCooldown = Math.max(0, rollCooldown - dt)

  // start a U-turn or a dodge (never both at once)
  if (i.uTurn && uTurnT <= 0 && !rolling(f)) uTurnT = UTURN_TIME
  else if (i.dodge && uTurnT <= 0 && !rolling(f) && rollCooldown <= 0) {
    rollT = ROLL_TIME
    rollDir = i.dodge === 'right' ? 1 : -1
    rollCooldown = ROLL_COOLDOWN
    vel = add(vel, scale(rightIn(f), rollDir * DODGE_IMPULSE))
  }

  // turning: a scripted cobra turn during a U-turn (playtest: "a vertical 180 then 180 barrel roll": the nose pulls
  // up and over until you're heading back upside down, then a half roll sets you right side up), otherwise the stick,
  // about the ship's own axes
  if (uTurnT > 0) {
    const u0 = 1 - uTurnT / UTURN_TIME
    uTurnT = Math.max(0, uTurnT - dt)
    const u1 = 1 - uTurnT / UTURN_TIME
    const part = (u: number, a: number, b: number) => smooth(clamp((u - a) / (b - a), 0, 1))
    const over = 180 * (part(u1, 0, COBRA_PITCH) - part(u0, 0, COBRA_PITCH))
    const roll = 180 * (part(u1, COBRA_PITCH, 1) - part(u0, COBRA_PITCH, 1))
    const f2 = turn(fwd, up, over)
    up = turn(up, scale(fwd, -1), over)
    fwd = f2
    up = turn(up, rightIn({ fwd, up }), roll)
  } else {
    const s = env.steer
    const yawDeg = clamp(i.yaw, -1, 1) * s * TURN_RATE * dt
    const pitchDeg = clamp(i.pitch, -1, 1) * s * TURN_RATE * dt
    const rollDeg = clamp(i.roll, -1, 1) * s * ROLL_RATE * dt
    fwd = turn(fwd, rightIn({ fwd, up }), yawDeg)
    const f2 = turn(fwd, up, pitchDeg)
    up = turn(up, scale(fwd, -1), pitchDeg)
    fwd = f2
    up = turn(up, rightIn({ fwd, up }), rollDeg)
  }
  // keep the frame square
  fwd = norm(fwd)
  up = norm(sub(up, scale(fwd, dot(up, fwd))))

  // thrust: the engines add speed along the nose only up to the governor; reverse only down to -REVERSE
  const tr = env.traits
  const t = stepTank(f.tank, i.boost, dt, tr?.tank ?? 1)
  const along = dot(vel, fwd)
  const gov = t.boosting ? BOOST * (tr?.boostSpeed ?? 1) : CRUISE * (tr?.cruise ?? 1)
  let a = { x: 0, y: 0, z: 0 }
  const push = clamp(i.thrust, -1, 1) * THRUST + (t.boosting ? BOOST_THRUST : 0)
  if (push > 0 && along < gov) a = add(a, scale(fwd, Math.min(push, (gov - along) / dt)))
  if (push < 0 && along > -REVERSE) a = add(a, scale(fwd, Math.max(push, (-REVERSE - along) / dt)))
  a = add(a, scale(up, clamp(i.lift, -1, 1) * LIFT_THRUST))
  a = add(a, scale(cross(up, fwd), clamp(i.strafe, -1, 1) * STRAFE_THRUST))
  a = add(a, gravityAt(f.pos, env.gravity))
  for (const b of env.bodies ?? []) {
    const to = sub(b.c, f.pos)
    const d = Math.max(1, len(to))
    a = add(a, scale(to, Math.min(GRAV_CAP, b.gm / (d * d)) / d))
  }
  a = add(a, boundary(f.pos).push)
  vel = scale(add(vel, scale(a, dt)), Math.exp(-DRAG * (env.dragScale ?? 1) * dt))
  const cap = Math.min(VMAX, env.speedCap ?? Infinity)
  const sp = len(vel)
  if (sp > cap) vel = scale(vel, cap / sp)

  if (rollT > 1e-6) rollT = Math.max(0, rollT - dt)
  const raw = add(f.pos, scale(add(vel, env.drag), dt))
  let pos = contain(raw, env.carrierGone)
  for (const b of env.bodies ?? []) {
    const off = sub(pos, b.c)
    const d = len(off)
    if (d < b.r * 1.05) pos = add(b.c, scale(d > 1e-6 ? scale(off, 1 / d) : { x: 0, y: 1, z: 0 }, b.r * 1.05))
  }
  // hitting something solid (the star, the wall, the roof) takes away the speed into it
  const n = sub(pos, raw)
  if (len(n) > 1e-9) {
    const nn = norm(n)
    const into = dot(vel, nn)
    if (into < 0) vel = sub(vel, scale(nn, into))
  }

  const e = eulerOf(fwd, up)
  return { pos, vel, fwd, up, ...e, speed: len(vel), tank: t.tank, rollT, rollDir, rollCooldown, uTurnT }
}
