// "For you", worked out in the browser from the search index. Pure, so it can be tested.
import type { Entry } from './search'

const SEQUEL = /\b(season\s*([2-9]|[1-9]\d)|[2-9](nd|rd|th)\s+season|part\s*[2-9]|cour\s*2|final season|II|III)\b/i

export interface Taste { favourites: string[]; liked: number[]; dropped: number[]; seen: number[] }

export function recommend(entries: Entry[], taste: Taste, limit = 20): { picks: Entry[]; genres: string[] } {
  const byId = new Map(entries.map((e) => [e.id, e]))
  const weight = new Map<string, number>()
  const add = (genre: string, n: number) => weight.set(genre, (weight.get(genre) ?? 0) + n)
  taste.favourites.forEach((g) => add(g, 3))
  taste.liked.forEach((id) => byId.get(id)?.genres.forEach((g) => add(g, 1)))
  taste.dropped.forEach((id) => byId.get(id)?.genres.forEach((g) => add(g, -1)))

  const genres = [...weight].filter(([, w]) => w > 0).sort((a, b) => b[1] - a[1]).slice(0, 4)
  if (!genres.length) return { picks: [], genres: [] }
  const top = new Map(genres)
  const total = genres.reduce((sum, [, w]) => sum + w, 0)
  const skip = new Set([...taste.seen, ...taste.dropped])

  const picks = entries
    .map((e, i) => {
      const match = e.genres.reduce((sum, g) => sum + (top.get(g) ?? 0), 0) / total
      // Mostly taste, then how good it is, with a little weight for being well known.
      return { e, value: match * 100 + e.score * 0.8 + 15 * (1 - i / entries.length), match }
    })
    .filter(({ e, match }) => match > 0 && e.score >= 65 && !skip.has(e.id) && !SEQUEL.test(e.title))
    .sort((a, b) => b.value - a.value)
    .slice(0, limit)
    .map((x) => x.e)
  return { picks, genres: genres.slice(0, 3).map(([g]) => g) }
}
