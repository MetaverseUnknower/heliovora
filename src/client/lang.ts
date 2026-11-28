// The player's language (picked on the deck, shared/i18n.ts): t() is every on-screen word in it.
import { Key, tr } from '../shared/i18n'
import { hudState } from './hudState'

export const t = (key: Key, p: Record<string, string | number> = {}) => tr(hudState.lang, key, p)
