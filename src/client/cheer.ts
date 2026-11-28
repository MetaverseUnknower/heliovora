// The winners cheer on the deck while the Victory music plays (shared/celebrate.ts): each client plays its own
// player's emotes, as scenes are allowed to.
import { engine } from '@dcl/sdk/ecs'
import { triggerEmote } from '~system/RestrictedActions'
import { celebrate, Cheer } from '../shared/celebrate'
import { RunEvent } from '../shared/run'
import { hudState } from './hudState'
import { mySeat } from './me'
import { onEvent } from './net'

export function setupCheer() {
  let wonAt = 0
  let winner = false
  let lastCheerS = -1e9
  let lastEmote: Cheer | null = null
  onEvent((e: RunEvent) => {
    if (e.kind !== 'won') return
    wonAt = Date.now()
    winner = !!mySeat() // aboard a fighter when the star burned gold again
    lastCheerS = -1e9
    lastEmote = null
  })
  engine.addSystem(() => {
    if (!wonAt) return
    const sinceWonS = (Date.now() - wonAt) / 1000
    const emote = celebrate({ winner, onDeck: hudState.mode === 'hangar', sinceWonS, lastCheerS, lastEmote })
    if (!emote) return
    lastCheerS = sinceWonS
    lastEmote = emote
    triggerEmote({ predefinedEmote: emote }).catch(() => {})
  })
}
