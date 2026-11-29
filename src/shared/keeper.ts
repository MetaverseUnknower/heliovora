// Keeping each player's achievements (the server's Storage, per wallet): one write at a time per player. A win earns
// several at once (VICTORY, LONE GARDENER, UNTOUCHED), and each read the list, added itself and wrote it back
// together, so every write but the last was lost (playtest: "i am not convinced that i am getting achievements that i
// should be due"; the log showed VICTORY awarded as new twice). `fresh` is called once for each newly kept one.
export function createKeeper(
  get: (a: string) => Promise<string[] | undefined>, set: (a: string, v: string[]) => Promise<void>, fresh: (a: string, id: string) => void
) {
  const queue = new Map<string, Promise<unknown>>()
  return (a: string, id: string): Promise<void> => {
    const run = async () => {
      const had = (await get(a)) ?? []
      if (had.includes(id)) return
      await set(a, [...had, id])
      fresh(a, id)
    }
    // after the player's last one, whether it worked or not
    const next = (queue.get(a) ?? Promise.resolve()).then(run, run)
    queue.set(a, next.catch(() => {}))
    return next
  }
}
