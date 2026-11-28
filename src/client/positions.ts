// Where each fighter is drawn this frame (the pilot's own fighter and the smoothed others), so the star's tendrils
// can latch onto what you see.
import { Vec3 } from '../shared/vec'

const drawn = new Map<number, Vec3>()
export const setDrawn = (id: number, p: Vec3 | null) => (p ? drawn.set(id, p) : drawn.delete(id))
export const drawnAt = (id: number): Vec3 | undefined => drawn.get(id)
