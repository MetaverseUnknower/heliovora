import { describe, expect, it } from 'vitest'
import { HELLO_EVERY_S, helloDue, mergeAchievements } from '../src/shared/hello'

describe('asking the server for your saved records (hello)', () => {
  it('asks at once, then every HELLO_EVERY_S until the welcome arrives', () => {
    expect(helloDue(undefined, false, 10)).toBe(true)
    expect(helloDue(10, false, 10 + HELLO_EVERY_S - 0.1)).toBe(false)
    expect(helloDue(10, false, 10 + HELLO_EVERY_S)).toBe(true)
  })
  it('stops asking once welcomed', () => {
    expect(helloDue(undefined, true, 10)).toBe(false)
    expect(helloDue(1, true, 100)).toBe(false)
  })
})

describe('your achievements, as the server sends them again', () => {
  it('keeps one earned since the server read them', () => {
    expect(mergeAchievements(['bullseye'], ['kamikaze'])).toEqual(['bullseye', 'kamikaze'])
  })
  it('adds the saved ones without doubling any', () => {
    expect(mergeAchievements(['kamikaze'], ['kamikaze', 'slingshot'])).toEqual(['kamikaze', 'slingshot'])
    expect(mergeAchievements([], ['slingshot'])).toEqual(['slingshot'])
  })
})
