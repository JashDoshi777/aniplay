// Instant title search over the static index. Pure functions, so they can be tested with Node.

export interface Entry {
  id: number
  title: string
  format: string
  year: number
  episodes: number
  score: number
  genres: string[]
  cover: string
  color: string | null
  isAdult?: boolean
}
export interface Indexed extends Entry {
  names: { text: string; words: string[]; squashed: string; initials: string }[]
}
export type Row = [number, string, string, string[], string, number, number, number, string[], string, string]

const COVERS = 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/'

export const normalize = (s: string) =>
  s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/['’`]/g, '').replace(/&/g, ' and ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

function name(raw: string) {
  const text = normalize(raw)
  const words = text ? text.split(' ') : []
  return { text, words, squashed: words.join(''), initials: words.map((w) => w[0]).join('') }
}

export function toEntry([id, english, romaji, synonyms, format, year, episodes, score, genres, cover, color]: Row): Indexed {
  return {
    id, title: english || romaji, format, year, episodes, score, genres,
    // The stored "small" path looks soft on sharp screens.
    cover: cover && COVERS + cover.replace(/^small\//, 'medium/'), color: color || null,
    names: [english, romaji, ...synonyms].filter(Boolean).map(name).filter((n) => n.text),
  }
}

/** True if `a` is at most one edit (including a swapped pair) from `b`. */
function near(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  if (i === a.length && i === b.length) return true
  const rest = (x: number, y: number) => a.slice(x) === b.slice(y)
  return rest(i + 1, i + 1) || rest(i + 1, i) || rest(i, i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && rest(i + 2, i + 2))
}

/** A typo-tolerant prefix test: the start of `word` is within one edit of `token`. */
const nearPrefix = (token: string, word: string) =>
  near(token, word.slice(0, token.length)) || near(token, word.slice(0, token.length + 1)) || near(token, word.slice(0, token.length - 1))

type Query = { text: string; tokens: string[]; squashed: string }

function scoreName(n: Indexed['names'][number], q: Query): number {
  if (n.text === q.text) return 100
  if (n.text.startsWith(q.text)) return 90
  // Every typed word starts a word of the title, in any order.
  if (q.tokens.every((t) => n.words.some((w) => w.startsWith(t)))) return n.words[0].startsWith(q.tokens[0]) ? 80 : 70
  if (q.squashed.length >= 2 && n.initials.startsWith(q.squashed)) return n.initials === q.squashed ? 75 : 55
  if (q.squashed.length >= 3 && n.squashed.startsWith(q.squashed)) return 65
  if (q.squashed.length >= 3 && n.squashed.includes(q.squashed)) return 40
  return 0
}

function scoreTypo(n: Indexed['names'][number], q: Query): number {
  const ok = q.tokens.every((t) => n.words.some((w) => w.startsWith(t) || (t.length >= 4 && nearPrefix(t, w))))
  return ok ? 20 : 0
}

/** `entries` must be in popularity order: that is what breaks ties. */
export function search(entries: Indexed[], input: string, limit = 24): Entry[] {
  const text = normalize(input)
  if (!text) return []
  const q: Query = { text, tokens: text.split(' '), squashed: text.replace(/ /g, '') }

  const rank = (score: (n: Indexed['names'][number], q: Query) => number, skip: Set<number>) => {
    const hits: { e: Indexed; value: number }[] = []
    entries.forEach((e, i) => {
      if (skip.has(e.id)) return
      let best = 0
      // The first two names are the official titles; nicknames and synonyms count slightly less.
      e.names.forEach((n, k) => { best = Math.max(best, score(n, q) - (k < 2 ? 0 : 3)) })
      // Popularity is worth up to 30 points, so a famous show beats an obscure exact-prefix match.
      if (best > 0) hits.push({ e, value: best + 30 * (1 - Math.log10(i + 1) / Math.log10(entries.length + 1)) })
    })
    return hits.sort((a, b) => b.value - a.value).slice(0, limit).map((h) => h.e)
  }

  const found = rank(scoreName, new Set())
  // Only look for typos when the straight match comes up short.
  if (found.length < 6 && q.squashed.length >= 4) found.push(...rank(scoreTypo, new Set(found.map((e) => e.id))))
  return found.slice(0, limit)
}

let loading: Promise<Indexed[]> | undefined
let ready: Indexed[] | undefined

/** Downloads the index once; a failure can be retried on the next call. */
export function loadIndex(): Promise<Indexed[]> {
  loading ??= fetch('/search-index.json')
    .then((r) => (r.ok ? (r.json() as Promise<Row[]>) : Promise.reject(new Error(String(r.status)))))
    .then((rows) => (ready = rows.map(toEntry)))
    .catch((e) => { loading = undefined; throw e })
  return loading
}
export const loadedIndex = () => ready
