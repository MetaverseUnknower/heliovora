import { describe, expect, it } from 'vitest'
import { padButtons } from '../src/shared/touch'

describe("the phone's flying buttons", () => {
  it('a pilot gets fire, boost, dodge and U-turn', () => expect(padButtons('pilot')).toEqual(['fire', 'boost', 'dodge', 'uturn']))
  it('a gunner only fires: nothing from the turret boosts, dodges or turns', () => expect(padButtons('copilot')).toEqual(['fire']))
})
