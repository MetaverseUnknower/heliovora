// Smoothing other fighters (pure). A pilot sends its pose about 10 times a second; everyone else draws it a little in
// the past (delayMs), interpolating between the two poses either side. Sender clocks differ from ours, so each pose is
// placed on our clock by the smallest lag seen so far. A relaunch (seq bumped by 1000) or a big jump snaps.
import { turnTo } from './flight'

/** jets: which thrusters are firing (jets.ts packJets), so wingmates see them; optional. */
export type Pose = { x: number; y: number; z: number; yaw: number; pitch: number; bank: number; seq: number; t: number; jets?: number }

const EXTRAPOLATE_MS = 300
const SNAP_M = 40
const KEEP = 20

function mix(a: Pose, b: Pose, u: number): Pose {
  const l = (p: number, q: number) => p + (q - p) * u
  return {
    x: l(a.x, b.x), y: l(a.y, b.y), z: l(a.z, b.z),
    yaw: (((a.yaw + turnTo(a.yaw, b.yaw) * u) % 360) + 360) % 360,
    pitch: l(a.pitch, b.pitch), bank: a.bank + turnTo(a.bank, b.bank) * u, // the short way round
    seq: u < 1 ? a.seq : b.seq, t: l(a.t, b.t), jets: b.jets ?? a.jets
  }
}

export type Bounds = { min: number; max: number; top: number }

export function createSmoother(delayMs = 120, bounds?: Bounds) {
  const keep = (q: Pose): Pose =>
    bounds
      ? { ...q, x: Math.max(bounds.min + 1, Math.min(bounds.max - 1, q.x)), y: Math.min(bounds.top, q.y), z: Math.max(bounds.min + 1, Math.min(bounds.max - 1, q.z)) }
      : q
  let buf: Pose[] = []
  let offset = Infinity // our clock minus the sender's, the smallest seen

  return {
    push(p: Pose, now: number) {
      const last = buf[buf.length - 1]
      if (last && p.seq <= last.seq) return
      const jump = last && (p.seq >= last.seq + 1000 || Math.hypot(p.x - last.x, p.y - last.y, p.z - last.z) > SNAP_M)
      if (jump) buf = []
      offset = Math.min(offset, now - p.t)
      buf.push(p)
      if (buf.length > KEEP) buf.shift()
    },
    at(now: number): Pose | null {
      if (!buf.length) return null
      const rt = now - offset - delayMs
      if (buf.length === 1 || rt <= buf[0].t) return rt <= buf[0].t ? buf[0] : buf[buf.length - 1]
      for (let i = buf.length - 1; i > 0; i--) {
        const a = buf[i - 1]
        const b = buf[i]
        if (rt >= a.t && rt <= b.t) return mix(a, b, b.t > a.t ? (rt - a.t) / (b.t - a.t) : 1)
      }
      // past the newest pose: carry on along the last motion for a moment, then hold
      const a = buf[buf.length - 2]
      const b = buf[buf.length - 1]
      const ahead = Math.min(rt - b.t, EXTRAPOLATE_MS)
      return keep(b.t > a.t ? mix(a, b, 1 + ahead / (b.t - a.t)) : b)
    }
  }
}
export type Smoother = ReturnType<typeof createSmoother>
