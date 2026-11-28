// The copilot's turret (pure): it turns all the way round and covers the upper half of the sky around the fighter.
export const TURRET_PITCH = { min: -10, max: 85 }

export function clampTurret(yawRel: number, pitch: number): { yawRel: number; pitch: number } {
  const y = ((((yawRel + 180) % 360) + 360) % 360) - 180
  return { yawRel: y, pitch: Math.max(TURRET_PITCH.min, Math.min(TURRET_PITCH.max, pitch)) }
}
