// The leaderboards (pure; playtest: "add leaderboards and achievements"): the fastest victories, with their crews, and
// the pilots with the most victories. Kept in the server's scene Storage; shown on the deck's RECORDS panel.
export const BOARD_SIZE = 10
export type Fastest = { s: number; crew: string[] }[] // seconds, the crew's names
export type Wins = Record<string, { name: string; n: number }> // by wallet

export function addFastest(b: Fastest, e: { s: number; crew: string[] }): Fastest {
  return [...b, { s: Math.round(e.s * 10) / 10, crew: e.crew }].sort((x, y) => x.s - y.s).slice(0, BOARD_SIZE)
}
export function addWins(w: Wins, crew: { a: string; name: string }[]): Wins {
  const out = { ...w }
  for (const c of crew) out[c.a] = { name: c.name, n: (out[c.a]?.n ?? 0) + 1 }
  return out
}
export const topWins = (w: Wins) => Object.values(w).sort((x, y) => y.n - x.n).slice(0, BOARD_SIZE)

/** Your own record (Storage per wallet): your victories and your best time in seconds (0 until you win). */
export type Mine = { wins: number; best: number }
export function addMine(m: Mine | undefined, s: number): Mine {
  const t = Math.round(s * 10) / 10
  return { wins: (m?.wins ?? 0) + 1, best: m?.best ? Math.min(m.best, t) : t }
}

// the records wall in the hangar (client/recordsWall.ts): one line per place, cut to fit its boards
export const WALL_LINE = 34
export const mss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
const fit = (l: string) => ([...l].length > WALL_LINE ? [...l].slice(0, WALL_LINE - 1).join('') + '…' : l)
export const fastestLines = (f: Fastest) => f.map((e, i) => fit(`${i + 1}.  ${mss(e.s)}  ${e.crew.join(', ')}`))
export const winsLines = (w: { name: string; n: number }[]) => w.map((e, i) => fit(`${i + 1}.  ${e.name}  ·  ${e.n}`))
