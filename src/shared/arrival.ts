// The card on stepping onto the deck (spec, "The card": "On arrival, a card gives the objective ... and the controls"):
// the objective for everyone (the briefing video tells it too, but it can be skipped), and on a phone the phone's
// controls under it (desktop has its keyboard in practice and the CONTROLS tab).
export function arrivalCard(phone: boolean, say: (key: 'objective' | 'phoneCard') => string): string {
  return phone ? `${say('objective')}\n\n${say('phoneCard')}` : say('objective')
}

/** How many lines a card's text takes in a box `widthPx` wide at `fontPx`: each line wraps by its width (a CJK
 *  character is about a full em, anything else about half). The card's height was counted by newlines alone, so a
 *  long line that wrapped ran out of its box. */
export function cardLines(text: string, widthPx: number, fontPx: number): number {
  const perLine = Math.max(1, widthPx / fontPx)
  return text.split('\n').reduce((n, line) => {
    let ems = 0
    for (const ch of line) ems += /[ᄀ-ᇿ⺀-鿿가-힯＀-￯]/.test(ch) ? 1 : 0.5
    return n + Math.max(1, Math.ceil(ems / perLine))
  }, 0)
}
