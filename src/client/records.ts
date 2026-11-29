// Achievements and leaderboards on this client (shared/achievements.ts, shared/leaderboard.ts; the server decides and
// keeps them): yours arrive with the welcome, a new one with a banner, the boards on arrival and after each win.
import { Achievement } from '../shared/achievements'
import { hudState } from './hudState'
import { t } from './lang'
import { onEvent } from './net'
import { sfx } from './audio'

export function setupRecords() {
  onEvent((e) => {
    if (e.kind === 'welcome' && e.achievements) hudState.achievements = [...e.achievements]
    else if (e.kind === 'records') hudState.records = { fastest: e.fastest, wins: e.wins }
    else if (e.kind === 'mine') hudState.mine = { wins: e.wins, best: e.best }
    else if (e.kind === 'achieved') {
      if (!hudState.achievements.includes(e.id)) hudState.achievements = [...hudState.achievements, e.id]
      hudState.banner = t('achieved', { name: t(`a_${e.id}` as Parameters<typeof t>[0]) })
      hudState.bannerIcon = ''
      hudState.bannerUntil = Date.now() + 4500
      sfx('fx_boost', 0.5)
    }
  })
}
export const earned = (id: Achievement) => hudState.achievements.includes(id)
