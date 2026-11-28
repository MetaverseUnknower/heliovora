import { buildArena } from './arena'
import { setupNet } from './net'
import { setupStarView } from './starView'

export function startClient() {
  setupNet()
  buildArena()
  setupStarView()
}
