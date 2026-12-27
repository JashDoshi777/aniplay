import type { ListEntry } from './anilist'
import { markEpisodes, marks, myList, type Saved, type Status } from './store'

const STATUS: Record<ListEntry['status'], Status> = {
  CURRENT: 'watching', REPEATING: 'watching', PAUSED: 'watching', PLANNING: 'planning', COMPLETED: 'completed', DROPPED: 'dropped',
}

/** Adds what's missing and fills in progress. Never removes or overrides your own choices. */
export function importEntries(entries: ListEntry[]) {
  const have = new Map(myList.get().map((x) => [x.id, x]))
  const added: Saved[] = []
  const now = Date.now()
  const keys: string[] = []
  const marked = marks.get()
  let skipped = 0
  for (const e of entries) {
    const m = e.media
    if (m.isAdult) { skipped++; continue }
    const status = STATUS[e.status] ?? 'planning'
    const existing = have.get(m.id)
    if (!existing) {
      const item: Saved = { id: m.id, title: m.title.english || m.title.romaji, cover: m.coverImage.extraLarge, color: m.coverImage.color, status, addedAt: now, updatedAt: now }
      have.set(m.id, item)
      added.push(item)
    } else if (!existing.status) have.set(m.id, { ...existing, status, updatedAt: now })
    // Episodes you have explicitly marked here, either way, are left alone.
    for (let ep = 1; ep <= Math.min(e.progress, 2000); ep++) if (!marked[`${m.id}:${ep}`]) keys.push(`${m.id}:${ep}`)
  }
  myList.set([...added, ...myList.get().map((x) => have.get(x.id)!)])
  markEpisodes(keys, true)
  return { added: added.length, episodes: keys.length, skipped }
}
