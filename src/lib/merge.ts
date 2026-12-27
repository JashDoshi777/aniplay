import type { Profile, Progress, Saved } from './store'

export interface UserData {
  history: Record<string, Progress>
  watched: Record<string, number>
  list: Saved[]
  removed: Record<string, number> // "h:<id>" or "l:<id>" -> when it was removed
  profile: Profile
  marks: Record<string, number>
}

/** Combines two copies (this device and the cloud). The newest action wins. */
export function merge(a: UserData, b: UserData): UserData {
  const removed = { ...a.removed }
  for (const [k, t] of Object.entries(b.removed)) removed[k] = Math.max(t, removed[k] ?? 0)

  const history: UserData['history'] = {}
  for (const [id, p] of [...Object.entries(a.history), ...Object.entries(b.history)])
    if (p.at > (removed[`h:${id}`] ?? 0) && p.at >= (history[id]?.at ?? 0)) history[id] = p

  // The most recent hand mark wins, whichever way it went.
  const marks = { ...a.marks }
  for (const [k, v] of Object.entries(b.marks ?? {})) if (Math.abs(v) > Math.abs(marks[k] ?? 0)) marks[k] = v

  const watched: UserData['watched'] = {}
  for (const side of [a, b])
    for (const [k, v] of Object.entries(side.watched)) {
      // A copy that hasn't heard about "not watched" holds out-of-date progress.
      if ((marks[k] ?? 0) < 0 && side.marks?.[k] !== marks[k]) continue
      watched[k] = Math.max(v, watched[k] ?? 0)
    }

  const stamp = (x: Saved) => x.updatedAt ?? x.addedAt ?? 0
  const byId = new Map<number, Saved>()
  for (const item of [...a.list, ...b.list]) {
    const other = byId.get(item.id)
    if (stamp(item) >= (removed[`l:${item.id}`] ?? 0) && stamp(item) >= (other ? stamp(other) : 0)) byId.set(item.id, item)
  }
  const list = [...byId.values()].sort((x, y) => (y.addedAt ?? 0) - (x.addedAt ?? 0) || x.id - y.id)

  const profile = b.profile.at > a.profile.at ? b.profile : a.profile

  return { history, watched, list, removed, profile, marks }
}
