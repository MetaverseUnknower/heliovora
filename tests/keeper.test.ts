import { describe, expect, it } from 'vitest'
import { createKeeper } from '../src/shared/keeper'

// a store whose reads and writes take a while, like the server's Storage
function slowStore() {
  const data = new Map<string, string[]>()
  const wait = () => new Promise((r) => setTimeout(r, 5))
  return {
    data,
    get: async (a: string) => { await wait(); return data.get(a) },
    set: async (a: string, v: string[]) => { await wait(); data.set(a, v) }
  }
}

describe('keeping achievements (playtest: "i am not convinced that i am getting achievements that i should be due")', () => {
  it('keeps every one of several earned at the same moment (a win: victory, lone, untouched)', async () => {
    const s = slowStore()
    const fresh: string[] = []
    const keep = createKeeper(s.get, s.set, (_a, id) => fresh.push(id))
    await Promise.all([keep('a', 'victory'), keep('a', 'lone'), keep('a', 'untouched')])
    expect(s.data.get('a')!.sort()).toEqual(['lone', 'untouched', 'victory'])
    expect(fresh.sort()).toEqual(['lone', 'untouched', 'victory'])
  })
  it('announces one only the first time', async () => {
    const s = slowStore()
    const fresh: string[] = []
    const keep = createKeeper(s.get, s.set, (_a, id) => fresh.push(id))
    await keep('a', 'victory')
    await Promise.all([keep('a', 'victory'), keep('a', 'victory')])
    expect(fresh).toEqual(['victory'])
  })
  it('keeps going after a failed write', async () => {
    const s = slowStore()
    let fail = true
    const keep = createKeeper(s.get, async (a, v) => { if (fail) { fail = false; throw new Error('x') } await s.set(a, v) }, () => {})
    await keep('a', 'victory').catch(() => {})
    await keep('a', 'lone')
    expect(s.data.get('a')).toEqual(['lone'])
  })
})
