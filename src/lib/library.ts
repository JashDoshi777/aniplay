// Things worked out from your list and history together.
import { fetchNewEpisodes, useAsync } from './anilist'
import { history, isWatched, marks, myList, watched } from './store'

/** Shows you follow that released an episode recently which you haven't watched. */
export function useNewEpisodes() {
  const list = myList.use(), hist = history.use()
  watched.use()
  marks.use()
  const dropped = new Set(list.filter((x) => x.status === 'dropped').map((x) => x.id))
  const ids = [...new Set([...list.map((x) => x.id), ...Object.values(hist).map((p) => p.id)])]
    .filter((id) => !dropped.has(id)).slice(0, 500).sort((a, b) => a - b)
  const hour = Math.floor(Date.now() / 3_600_000) // look again as time passes
  const { data } = useAsync(() => fetchNewEpisodes(ids), [ids.join(), hour])
  return (data ?? []).filter((x) => !isWatched(x.media.id, x.episode))
}

/** Where "play" should go: from where you were, past anything already watched. */
export function nextEpisode(id: number, aired: number) {
  const last = history.get()[id]?.ep
  for (let ep = last ?? 1; ep <= aired; ep++) if (!isWatched(id, ep)) return ep
  return last ?? 1
}
