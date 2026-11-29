// The copilot's turret (pure): it turns all the way round and covers the upper half of the sky around the fighter.
export const TURRET_PITCH = { min: -10, max: 85 }

export function clampTurret(yawRel: number, pitch: number): { yawRel: number; pitch: number } {
  const y = ((((yawRel + 180) % 360) + 360) % 360) - 180
  return { yawRel: y, pitch: Math.max(TURRET_PITCH.min, Math.min(TURRET_PITCH.max, pitch)) }
}

/** The turret's aim, held in the world (playtest: "copilot is pretty much unplayable because your cursor is moving
 *  relative to the ship. you should be able to control your direction of shooting independent of the ship"): the
 *  mouse moves `yaw`/`pitch` (degrees, the world's), the turret turns under it as the ship turns (`yawRel`, its pitch
 *  over the deck), and only the turret's reach over the ship (TURRET_PITCH) ever moves the aim for you. */
export type TurretAim = { yaw: number; pitch: number; yawRel: number; pitchRel: number }
export function turretAim(prev: { yaw: number; pitch: number }, shipYaw: number, shipPitch: number, dYaw: number, dPitch: number): TurretAim {
  const want = clampTurret(prev.yaw + dYaw - shipYaw, prev.pitch + dPitch - shipPitch)
  return { yaw: shipYaw + want.yawRel, pitch: shipPitch + want.pitch, yawRel: want.yawRel, pitchRel: want.pitch }
}
