// A Galaxy Gardeners trait as the Species Showcase writes it (pure): the game's data reads "<value> <category>" ("none
// radiation", "humid moisture", "temperate temperature"), plainly worded for the wall.
const RICH = new Set(['calcium', 'iron', 'silicon'])

export function traitPhrase(raw: string): string {
  const t = raw.replace(/_/g, ' ').trim()
  const i = t.lastIndexOf(' ')
  if (i < 0) return t
  let v = t.slice(0, i)
  const cat = t.slice(i + 1)
  if (cat === 'radiation' && v === 'none') return 'no radiation'
  if (cat === 'moisture') return `${v} climate`
  if (cat === 'temperature') return v
  if (cat === 'gravity' && v === 'micro') return 'microgravity'
  if (cat === 'soil') {
    v = v.replace(/ rich$/, '')
    if (RICH.has(v)) return `${v}-rich soil`
  }
  return `${v} ${cat}`
}
