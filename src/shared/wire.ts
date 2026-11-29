// Events go from the server to clients as JSON text in one message type; unknown kinds are dropped.
import { RunEvent } from './run'

const KINDS = new Set([
  'telegraph', 'grab', 'release', 'inhale', 'flare', 'open', 'close', 'roar', 'dead', 'launch', 'down', 'relaunch',
  'won', 'lost', 'reset', 'wake', 'blind', 'welcome', 'achieved', 'records', 'mine', 'riftRam', 'swapAsk', 'swapped', 'stir'
])

export const encodeEvent = (e: RunEvent) => JSON.stringify(e)

export function decodeEvent(s: string): RunEvent | null {
  try {
    const e = JSON.parse(s)
    return e && typeof e === 'object' && KINDS.has(e.kind) ? (e as RunEvent) : null
  } catch {
    return null
  }
}

export const normalizeAddress = (a: string) => (a || '').toLowerCase()
