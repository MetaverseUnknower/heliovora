// Achievements and leaderboards on this client (shared/achievements.ts, shared/leaderboard.ts; the server decides and
// keeps them): yours arrive with the welcome, a new one (anyone's) as a card at the top right (hud.tsx Toast), the boards on arrival and after each win.
import { engine } from '@dcl/sdk/ecs'
import { Achievement } from '../shared/achievements'
import { hudState } from './hudState'
import { onEvent, send } from './net'
import { helloDue, mergeAchievements } from '../shared/hello'
import { myAddress } from './me'
import { sfx } from './audio'

// asking for your saved achievements and records until they arrive (shared/hello.ts)
let welcomed = false
let helloAt: number | undefined
function stepHello() {
  const now = Date.now() / 1000
  if (!helloDue(helloAt, welcomed, now)) return
  helloAt = now
  send({ kind: 'hello' })
}

export function setupRecords() {
  engine.addSystem(stepToasts)
  engine.addSystem(stepHello)
  onEvent((e) => {
    if (e.kind === 'welcome') {
      welcomed = true
      if (e.achievements) hudState.achievements = mergeAchievements(hudState.achievements, e.achievements)
    }
    else if (e.kind === 'records') hudState.records = { fastest: e.fastest, wins: e.wins }
    else if (e.kind === 'mine') hudState.mine = { wins: e.wins, best: e.best }
    else if (e.kind === 'achieved') {
      // a card each, queued (a win can earn two at once); yours lit and chimed, someone else's smaller with their name
      const mine = !e.a || e.a === myAddress()
      if (mine && !hudState.achievements.includes(e.id)) hudState.achievements = [...hudState.achievements, e.id]
      if (!hudState.toasts.length) hudState.toastAt = Date.now()
      hudState.toasts = [...hudState.toasts, { id: e.id, who: e.who ?? '', mine, chimed: false }]
    }
  })
}
export const TOAST_MS = 5000
// the achievement cards: the first in the queue shows for TOAST_MS, then the next, a chime as each one goes up
function stepToasts() {
  const h = hudState
  const now = Date.now()
  if (!h.toasts.length) return
  if (now - h.toastAt >= TOAST_MS) {
    h.toasts = h.toasts.slice(1)
    h.toastAt = now
    if (!h.toasts.length) return
  }
  const first = h.toasts[0]
  if (!first.chimed) {
    first.chimed = true
    sfx(first.mine ? 'fx_boost' : 'fx_puff', first.mine ? 0.6 : 0.3)
  }
}
export const earned = (id: Achievement) => hudState.achievements.includes(id)
