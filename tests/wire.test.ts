import { describe, expect, it } from 'vitest'
import { decodeEvent, encodeEvent } from '../src/shared/wire'

describe('welcome (first visit or not) reaches the client', () => {
  it('survives the wire', () => {
    expect(decodeEvent(encodeEvent({ kind: 'welcome', first: true }))).toEqual({ kind: 'welcome', first: true })
  })
})
