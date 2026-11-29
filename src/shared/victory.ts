// The victory (pure; playtest: "can we make the victory animation at the end show the entire structure falling away
// and then the sun prominences calming down as the normal star grows into its former size?"). t: seconds since the
// killing blow. All over before the carrier comes back for you (carrier.ts RETURN_S).
export const VICTORY_S = 8

const ease = (k: number) => {
  const x = Math.max(0, Math.min(1, k))
  return x * x * (3 - 2 * x)
}

export function victory(t: number): { fall: number; canopyGone: boolean; arcs: number; star: number } {
  // the canopy breaks up and falls away over 3.5 s, accelerating (gone at 1)
  const fall = Math.max(0, Math.min(1, t / 3.5))
  // the prominences rage for 2 s, then calm over 5 (1: all of them, full size; 0: none)
  const arcs = t < 2 ? 1 : Math.max(0, 1 - ease((t - 2) / 5))
  // the star grows from inside its canopy (0.92) back to its full size (1.1) as they calm
  const star = 0.92 + 0.18 * ease((t - 1.5) / 6)
  return { fall, canopyGone: fall >= 1, arcs: arcs < 0.02 ? 0 : arcs, star }
}
