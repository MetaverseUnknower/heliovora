// The scramble (pure; playtest: "let's make the last 10 seconds of the countdown more dramatic...the overhead lights of
// the carrier go out, and a bunch of cyberpunk-looking uplighting and accent lighting ... the players can all be seen
// running from their pads to the ship and hopping in before they all fly out in formation").
export const DARK_S = 10 // the lights go down this long before the launch
export const RUN_S = 2.5 // the crew run for their ships this long before it

export function scramble(phase: string, countdownEnds: number, now: number): { dark: boolean; run: boolean } {
  const left = (countdownEnds - now) / 1000
  const counting = phase === 'countdown' && countdownEnds > 0
  return { dark: (counting && left <= DARK_S) || phase === 'launching', run: counting && left <= RUN_S }
}
