import { useSyncExternalStore } from 'react'
import { showToast } from './toast'

export type Status = 'watching' | 'planning' | 'completed' | 'dropped'
export const STATUSES: { value: Status; label: string }[] = [
  { value: 'watching', label: 'Watching' }, { value: 'planning', label: 'Plan to watch' },
  { value: 'completed', label: 'Completed' }, { value: 'dropped', label: 'Dropped' },
]
export interface Saved { id: number; title: string; cover: string; color: string | null; addedAt?: number; updatedAt?: number; status?: Status }
export interface Progress extends Saved { ep: number; position: number; duration: number; at: number }

export function persisted<T>(key: string, initial: T) {
  // A value of the wrong shape (old version, manual edit) would crash every page that reads it.
  const parse = (raw: string | null): T => {
    if (!raw) return initial
    try {
      const v = JSON.parse(raw)
      const sameShape = v !== null && typeof v === typeof initial && Array.isArray(v) === Array.isArray(initial)
      if (!sameShape) return initial
      return typeof initial === 'object' && !Array.isArray(initial) ? { ...initial, ...v } : v
    } catch {
      return initial
    }
  }
  let value = initial
  try { value = parse(localStorage.getItem(key)) } catch { /* blocked storage: start fresh */ }
  const listeners = new Set<() => void>()
  const set = (next: T) => {
    value = next
    try { localStorage.setItem(key, JSON.stringify(next)) } catch { /* private mode */ }
    listeners.forEach((l) => l())
  }
  const subscribe = (l: () => void) => {
    listeners.add(l)
    return () => void listeners.delete(l)
  }
  // Another tab saved: adopt it, so this tab doesn't later overwrite it with old data.
  addEventListener('storage', (e) => {
    if (e.key !== key && e.key !== null) return
    value = parse(e.key === null ? null : e.newValue)
    listeners.forEach((l) => l())
  })
  return {
    get: () => value,
    set,
    subscribe,
    use: () => useSyncExternalStore(subscribe, () => value),
  }
}

export const theme = persisted<'light' | 'dark'>('aniplay:theme', (document.documentElement.dataset.theme as 'dark') || 'dark')
theme.subscribe(() => { document.documentElement.dataset.theme = theme.get() })
export const history = persisted<Record<number, Progress>>('aniplay:history', {})
export const watched = persisted<Record<string, number>>('aniplay:watched', {}) // "id:ep" -> 0..1
export const myList = persisted<Saved[]>('aniplay:list', [])
export const prefs = persisted('aniplay:prefs', { track: 'sub' as 'sub' | 'hsub' | 'dub', autoNext: true, autoSkip: true, mineOnly: false, shield: true })

export function saveProgress(item: Saved, ep: number, position: number, duration: number) {
  history.set({ ...history.get(), [item.id]: { ...item, ep, position, duration, at: Date.now() } })
  if (duration > 0) {
    const key = `${item.id}:${ep}`
    watched.set({ ...watched.get(), [key]: Math.max(watched.get()[key] ?? 0, Math.min(position / duration, 1)) })
  }
}

// Episodes marked by hand: +time means watched, -time means "not watched" (so it syncs both ways).
export const marks = persisted<Record<string, number>>('aniplay:marks', {})
export const isWatched = (id: number, ep: number) => (marks.get()[`${id}:${ep}`] ?? 0) > 0 || (watched.get()[`${id}:${ep}`] ?? 0) > 0.9

export function setWatched(id: number, episodes: number[], seen: boolean) {
  markEpisodes(episodes.map((ep) => `${id}:${ep}`), seen)
}
export function markEpisodes(keys: string[], seen: boolean) {
  const at = Date.now()
  const nextMarks = { ...marks.get() }, nextWatched = { ...watched.get() }
  for (const key of keys) {
    nextMarks[key] = seen ? at : -at
    if (!seen) delete nextWatched[key]
  }
  marks.set(nextMarks)
  watched.set(nextWatched)
}

export function setStatus(id: number, status: Status) {
  myList.set(myList.get().map((x) => (x.id === id ? { ...x, status, updatedAt: Date.now() } : x)))
}

// Removals are remembered so another device can't bring an item back.
export const removed = persisted<Record<string, number>>('aniplay:removed', {})
const markRemoved = (key: string) => removed.set({ ...removed.get(), [key]: Date.now() })

export function toggleList(item: Saved) {
  const at = myList.get().findIndex((x) => x.id === item.id)
  if (at >= 0) {
    const old = myList.get()[at]
    markRemoved(`l:${item.id}`)
    myList.set(myList.get().filter((x) => x.id !== item.id))
    showToast('Removed from My List', () => {
      if (myList.get().some((x) => x.id === old.id)) return
      const next = [...myList.get()]
      next.splice(at, 0, { ...old, updatedAt: Date.now() }) // newer than the removal, so it survives sync
      myList.set(next)
    })
  } else myList.set([{ ...item, addedAt: Date.now() }, ...myList.get()])
}

export function removeHistory(id: number, message = 'Removed from history') {
  const old = history.get()[id]
  markRemoved(`h:${id}`)
  const next = { ...history.get() }
  delete next[id]
  history.set(next)
  if (old) showToast(message, () => history.set({ ...history.get(), [id]: { ...old, at: Date.now() } }))
}

/** Marks the episode in Continue watching as seen, then offers the next one, or drops the show if none is out. */
export function finishEpisode(id: number, hasNext: boolean) {
  const old = history.get()[id]
  if (!old) return
  const key = `${id}:${old.ep}`
  const mark = marks.get()[key] ?? 0, share = watched.get()[key]
  markEpisodes([key], true)
  const next = { ...history.get() }
  if (hasNext) next[id] = { ...old, ep: old.ep + 1, position: 0, duration: 0, at: Date.now() }
  else { markRemoved(`h:${id}`); delete next[id] }
  history.set(next)
  showToast(hasNext ? `Episode ${old.ep} marked watched` : 'Marked watched and removed', () => {
    history.set({ ...history.get(), [id]: { ...old, at: Date.now() } })
    markEpisodes([key], mark > 0)
    if (share !== undefined) watched.set({ ...watched.get(), [key]: share })
  })
}

export interface Profile { name: string; avatar: string; banner: string; bio: string; genres: string[]; at: number }
export const emptyProfile: Profile = { name: '', avatar: '', banner: '', bio: '', genres: [], at: 0 }
export const profile = persisted<Profile>('aniplay:profile', emptyProfile)
export const saveProfile = (change: Partial<Profile>) => profile.set({ ...profile.get(), ...change, at: Date.now() })
