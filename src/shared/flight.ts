// Free flight (pure). Unlike Pod Squadron's corridor, the fighter has a real heading and goes wherever it points:
// the stick turns it (yaw and pitch), it always flies forward at cruise, boost and brake change its speed, a double-tap
// rolls it sideways out of trouble, and double-tap brake flips it round in a half loop. The star's pull and a
// tendril's tow drift it; near the arena's edge it is turned back toward the fight, and it can never leave the scene.
import { ARENA, PLANET } from './arena'
import { HANGAR } from './formation'
import { BoostTank, newTank, stepTank } from './boost'
import {
  BANK_DEG, BOOST, BRAKE, CRUISE, DASH_SPEED, EDGE_SOFT, MAX_PITCH, PULL_MAX, ROLL_COOLDOWN, ROLL_TIME, SPEED_EASE,
  TILT_EASE, TURN_RATE, UTURN_TIME
} from './tuning'
import { add, clamp, len, norm, scale, sub, Vec3 } from './vec'

export type FlightInput = { turnX: number; turnY: number; boost: boolean; brake: boolean; roll: 'left' | 'right' | null; uTurn: boolean }
export type Flight = {
  pos: Vec3
  yaw: number // degrees, 0 = +z, 90 = +x
  pitch: number // degrees, nose up positive
  bank: number // degrees, positive = right wing down (looks only)
  speed: number
  tank: BoostTank
  rollT: number // seconds of roll left
  rollDir: number
  rollCooldown: number
  uTurnT: number // seconds of U-turn left
  uTurnFrom: { yaw: number; pitch: number }
}
/** pull and drag are drift velocities in m/s; steer scales the stick (1 free, 0.2 held); speedCap (held) slows it. */
export type FlightEnv = { pull: Vec3; steer: number; drag: Vec3; speedCap?: number }

const RAD = Math.PI / 180
const wrap = (deg: number) => ((deg % 360) + 360) % 360
/** The signed shortest turn from a to b, in degrees. */
export const turnTo = (a: number, b: number) => ((((b - a) % 360) + 540) % 360) - 180

export function forward(yaw: number, pitch: number): Vec3 {
  const cp = Math.cos(pitch * RAD)
  return { x: Math.sin(yaw * RAD) * cp, y: Math.sin(pitch * RAD), z: Math.cos(yaw * RAD) * cp }
}
export const rightOf = (yaw: number): Vec3 => ({ x: Math.cos(yaw * RAD), y: 0, z: -Math.sin(yaw * RAD) })

export function newFlight(pos: Vec3, yaw: number): Flight {
  return {
    pos, yaw: wrap(yaw), pitch: 0, bank: 0, speed: CRUISE, tank: newTank(), rollT: 0, rollDir: 0, rollCooldown: 0,
    uTurnT: 0, uTurnFrom: { yaw: 0, pitch: 0 }
  }
}

export const rolling = (f: Flight) => f.rollT > 1e-6

/** The star's pull as a drift toward it: nothing at the arena's edge, PULL_MAX at the corona, ×4 while it inhales.
 *  Even inhaling it stays below BOOST, so boosting outward always escapes. */
export function pullAt(pos: Vec3, inhale: boolean): Vec3 {
  const to = sub(ARENA.center, pos)
  const d = len(to)
  const o = clamp((ARENA.radius - d) / (ARENA.radius - ARENA.coronaR), 0, 1)
  if (o === 0) return { x: 0, y: 0, z: 0 }
  return scale(norm(to), PULL_MAX * o * o * (inhale ? 4 : 1))
}

/** How far into the edge zone a point is: o 0..1 past radius − EDGE_SOFT, and up/down near the ceiling and floor. */
function edge(pos: Vec3) {
  const d = len(sub(pos, ARENA.center))
  const o = clamp((d - (ARENA.radius - EDGE_SOFT)) / EDGE_SOFT, 0, 1)
  const up = clamp((ARENA.floorY + EDGE_SOFT - pos.y) / EDGE_SOFT, 0, 1)
  const down = clamp((pos.y - (ARENA.ceilY - EDGE_SOFT)) / EDGE_SOFT, 0, 1)
  return { o, up, down }
}

/** The push back from the edge, and whether to warn the pilot. */
export function boundary(pos: Vec3): { push: Vec3; warn: boolean } {
  const { o, up, down } = edge(pos)
  const home = scale(norm(sub(ARENA.center, pos)), 30 * o * o)
  return { push: add(home, { x: 0, y: 30 * (up * up - down * down), z: 0 }), warn: o > 0 || up > 0 || down > 0 }
}

/** The hard wall: never more than radius + 6 from the centre, never 3 m past the ceiling or floor. */
function contain(p: Vec3): Vec3 {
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
  // the carrier: nobody flies through its hangar or over the deck crew's heads
  const overCarrier = q.x > HANGAR.x0 - 6 && q.x < HANGAR.x1 + 6 && q.z < HANGAR.z1 + 4
  const floor = overCarrier ? HANGAR.top + 8 : ARENA.floorY - 3
  return { x: q.x, y: clamp(q.y, floor, ARENA.ceilY + 3), z: q.z }
}

const smooth = (u: number) => u * u * (3 - 2 * u)

export function stepFlight(f: Flight, i: FlightInput, env: FlightEnv, dt: number): Flight {
  const k = (rate: number) => Math.min(1, dt * rate)
  let { yaw, pitch, rollT, rollDir, rollCooldown, uTurnT, uTurnFrom } = f
  rollCooldown = Math.max(0, rollCooldown - dt)

  // start a U-turn or a roll (never both at once)
  if (i.uTurn && uTurnT <= 0 && !rolling(f)) {
    uTurnT = UTURN_TIME
    uTurnFrom = { yaw, pitch }
  } else if (i.roll && uTurnT <= 0 && !rolling(f) && rollCooldown <= 0) {
    rollT = ROLL_TIME
    rollDir = i.roll === 'right' ? 1 : -1
    rollCooldown = ROLL_COOLDOWN
  }

  const { o, up, down } = edge(f.pos)
  if (uTurnT > 0) {
    // a scripted half loop: up and over, coming out facing the other way
    uTurnT = Math.max(0, uTurnT - dt)
    const u = 1 - uTurnT / UTURN_TIME
    yaw = wrap(uTurnFrom.yaw + 180 * smooth(u))
    pitch = clamp(uTurnFrom.pitch + 60 * Math.sin(Math.PI * u), -89, 89)
    if (uTurnT <= 0) pitch = uTurnFrom.pitch
  } else {
    yaw = wrap(yaw + i.turnX * env.steer * TURN_RATE * dt)
    pitch = clamp(pitch + i.turnY * env.steer * TURN_RATE * dt, -MAX_PITCH, MAX_PITCH)
    // near the edge, the fighter is turned back toward the fight, harder than the stick can turn it away
    if (o > 0) {
      const to = sub(ARENA.center, f.pos)
      const homeYaw = Math.atan2(to.x, to.z) / RAD
      const homePitch = Math.asin(clamp(to.y / Math.max(1e-6, len(to)), -1, 1)) / RAD
      const r = TURN_RATE * 3 * o * dt
      yaw = wrap(yaw + clamp(turnTo(yaw, homeYaw), -r, r))
      pitch += clamp(homePitch - pitch, -r, r)
    }
    if (down > 0) pitch -= TURN_RATE * 1.5 * down * dt
    if (up > 0) pitch += TURN_RATE * 1.5 * up * dt
    pitch = clamp(pitch, -MAX_PITCH, MAX_PITCH)
  }

  const t = stepTank(f.tank, i.boost, dt)
  const want = Math.min(t.boosting ? BOOST : i.brake ? BRAKE : CRUISE, env.speedCap ?? Infinity)
  // a held fighter is stopped hard; otherwise speed eases
  const speed = f.speed + (want - f.speed) * k(env.speedCap !== undefined && f.speed > want ? SPEED_EASE * 3 : SPEED_EASE)

  let v = scale(forward(yaw, pitch), speed)
  if (rollT > 1e-6) {
    v = add(v, scale(rightOf(yaw), rollDir * DASH_SPEED))
    rollT = Math.max(0, rollT - dt)
  }
  v = add(add(add(v, env.pull), env.drag), boundary(f.pos).push)
  const pos = contain(add(f.pos, scale(v, dt)))

  const wantBank = uTurnT > 0 ? 0 : i.turnX * env.steer * BANK_DEG
  return {
    pos, yaw, pitch, speed, tank: t.tank, rollT, rollDir, rollCooldown, uTurnT, uTurnFrom,
    bank: f.bank + (wantBank - f.bank) * k(TILT_EASE)
  }
}
