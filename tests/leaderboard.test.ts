import { describe, expect, it } from 'vitest'
import { addFastest, addWins, BOARD_SIZE, topWins , addMine, fastestLines, winsLines, WALL_LINE } from '../src/shared/leaderboard'

describe('leaderboards', () => {
  it('fastest victories: quickest first, kept to the top ten', () => {
    let b: ReturnType<typeof addFastest> = []
    for (let k = 0; k < 14; k++) b = addFastest(b, { s: 200 - k * 7, crew: [`p${k}`] })
    expect(b).toHaveLength(BOARD_SIZE)
    expect(b[0].s).toBe(200 - 13 * 7)
    for (let i = 1; i < b.length; i++) expect(b[i].s).toBeGreaterThanOrEqual(b[i - 1].s)
  })
  it('a slow win misses a full board; a fast one gets on it', () => {
    let b: ReturnType<typeof addFastest> = []
    for (let k = 0; k < BOARD_SIZE; k++) b = addFastest(b, { s: 100 + k, crew: ['x'] })
    expect(addFastest(b, { s: 500, crew: ['slow'] }).some((e) => e.crew[0] === 'slow')).toBe(false)
    expect(addFastest(b, { s: 50, crew: ['quick'] })[0].crew).toEqual(['quick'])
  })
  it('most victories: counts each pilot\'s wins by wallet, keeps their latest name', () => {
    let w = {}
    w = addWins(w, [{ a: '0x1', name: 'Ann' }, { a: '0x2', name: 'Bo' }])
    w = addWins(w, [{ a: '0x1', name: 'Annie' }])
    const t = topWins(w)
    expect(t[0]).toEqual({ name: 'Annie', n: 2 })
    expect(t[1]).toEqual({ name: 'Bo', n: 1 })
  })
})

describe('your own record (playtest: "let the player view their own records" on the wall)', () => {
  it('counts your victories and keeps your best time', () => {
    let m = addMine(undefined, 250.44)
    expect(m).toEqual({ wins: 1, best: 250.4 })
    m = addMine(m, 300)
    expect(m).toEqual({ wins: 2, best: 250.4 })
    expect(addMine(m, 199.96)).toEqual({ wins: 3, best: 200 })
  })
})

describe('the records wall\'s lines', () => {
  it('ranks the fastest victories as m:ss with their crews, cut to fit the board', () => {
    const lines = fastestLines([{ s: 222.5, crew: ['Ana', 'Bo'] }, { s: 61, crew: ['A very long pilot name indeed', 'Another long one', 'Third'] }])
    expect(lines[0]).toBe('1.  3:42  Ana, Bo')
    expect(lines[1].startsWith('2.  1:01  A very long pilot name')).toBe(true)
    expect(lines[1].length).toBeLessThanOrEqual(WALL_LINE)
  })
  it('ranks the most victories', () => {
    expect(winsLines([{ name: 'Ana', n: 7 }])).toEqual(['1.  Ana  ·  7'])
  })
})
