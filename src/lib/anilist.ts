import { allowed, visible } from './siteConfig'
import { site } from './site'
import { useEffect, useState } from 'react'

export interface Media {
  id: number
  idMal: number | null
  title: { romaji: string; english: string | null }
  coverImage: { extraLarge: string; large: string; color: string | null }
  bannerImage: string | null
  format: string | null
  status: string
  episodes: number | null
  seasonYear: number | null
  season: string | null
  startDate: { year: number | null; month: number | null }
  averageScore: number | null
  genres: string[]
  description: string | null
  isAdult?: boolean
  nextAiringEpisode: { episode: number; airingAt: number } | null
}

export interface Detail extends Media {
  duration: number | null
  trailer: { id: string; site: string } | null
  studios: { nodes: { name: string }[] }
  streamingEpisodes: { title: string; thumbnail: string }[]
  relations: Relations
  characters: { nodes: { id: number; name: { full: string }; image: { large: string } }[] }
  recommendations: { nodes: { mediaRecommendation: (Media & { isAdult: boolean }) | null }[] }
}

type Relations = { edges: { relationType: string; node: { id: number; type: string } }[] }

export const FIELDS = `id idMal title{romaji english} coverImage{extraLarge large color} bannerImage format status
  episodes seasonYear season startDate{year month} averageScore genres description(asHtml:false) nextAiringEpisode{episode airingAt}`

export const titleOf = (m: { title: Media['title'] }) => m.title.english || m.title.romaji
export const plain = (s: string | null) =>
  (s ?? '').replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '').replace(/\(Source:[^)]*\)/g, '').replace(/\s+/g, ' ').trim()
export const formatName = (f: string | null) =>
  ({ TV: 'TV', TV_SHORT: 'Short', MOVIE: 'Movie', OVA: 'OVA', ONA: 'ONA', SPECIAL: 'Special', MUSIC: 'Music' })[f ?? ''] ?? 'Anime'

/** Episodes that have aired so far. */
export function airedCount(m: Media): number {
  if (m.status === 'NOT_YET_RELEASED') return 0
  const next = m.nextAiringEpisode
  // A cached answer can be older than the air time it names.
  if (next) return next.airingAt <= Date.now() / 1000 ? next.episode : next.episode - 1
  // A running show on an unannounced break has neither a total nor a next date.
  const listed = m.status === 'RELEASING' ? ((m as Partial<Detail>).streamingEpisodes?.length ?? 0) : 0
  return m.episodes ?? (m.format === 'MOVIE' ? 1 : listed)
}

// AniList allows ~30 requests a minute, so: cache, de-duplicate, and back off on 429.
// The cache lives in Cache Storage, so it survives restarts without eating the quota history needs.
const FRESH = 10 * 60_000       // served as is
const STALE = 2 * 3600_000      // served at once, refreshed in the background
const FALLBACK = 7 * 86400_000  // served only if AniList can't be reached
const STORE = 'aniplay-api-v1'
const LIMIT = 200
type Entry = { at: number; data: unknown }
const memory = new Map<string, Entry>()
const pending = new Map<string, Promise<unknown>>()

const address = async (key: string) => {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key))
  return '/__api/' + [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('')
}
async function cached(key: string): Promise<Entry | undefined> {
  const hit = memory.get(key)
  if (hit) return hit
  try {
    const res = await (await caches.open(STORE)).match(await address(key))
    const entry = res ? ((await res.json()) as Entry) : undefined
    if (entry) memory.set(key, entry)
    return entry
  } catch {
    return undefined // no secure context or storage blocked: memory only
  }
}
async function remember(key: string, data: unknown) {
  const entry = { at: Date.now(), data }
  memory.delete(key)
  memory.set(key, entry)
  if (memory.size > LIMIT) memory.delete(memory.keys().next().value!)
  try {
    const store = await caches.open(STORE)
    await store.put(await address(key), new Response(JSON.stringify(entry), { headers: { 'Content-Type': 'application/json' } }))
    const keys = await store.keys()
    await Promise.all(keys.slice(0, Math.max(0, keys.length - LIMIT)).map((k) => store.delete(k)))
  } catch { /* memory still works */ }
}

function request<T>(key: string, body: string, retries: number): Promise<T> {
  const running = pending.get(key)
  if (running) return running as Promise<T>

  const run = async (attempt = 0): Promise<T> => {
    const res = await fetch('https://graphql.anilist.co', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      signal: AbortSignal.timeout(12_000),
    }).catch(() => null)
    // A rate-limited reply may lack CORS headers, which surfaces as a failed fetch.
    if ((!res || res.status === 429 || res.status >= 500) && attempt < retries && navigator.onLine) {
      const wait = Math.min(Number(res?.headers.get('Retry-After')) || 4 * 2 ** attempt, 60)
      await new Promise((r) => setTimeout(r, wait * 1000))
      return run(attempt + 1)
    }
    if (!res) throw new Error(navigator.onLine ? 'Could not reach AniList. Try again in a moment.' : 'You’re offline.')
    if (res.status === 429) throw new Error('AniList is busy. Try again in a minute.')
    const json = await res.json().catch(() => null)
    if (!json || !res.ok || json.errors) throw new Error(json?.errors?.[0]?.message ?? `AniList error ${res.status}`)
    void remember(key, json.data)
    return json.data as T
  }
  const p = run().finally(() => pending.delete(key))
  pending.set(key, p)
  return p
}

async function query_<T>(query: string, variables: Record<string, unknown> = {}, retries = 3, fresh = false): Promise<T> {
  const key = JSON.stringify([query, variables])
  const hit = fresh ? undefined : await cached(key)
  const age = hit ? Date.now() - hit.at : Infinity
  if (hit && age < FRESH) return hit.data as T
  const body = JSON.stringify({ query, variables })
  if (hit && age < STALE) {
    void request(key, body, 0).catch(() => {})
    return hit.data as T
  }
  try {
    return await request<T>(key, body, hit ? 0 : retries)
  } catch (error) {
    if (hit && age < FALLBACK) return hit.data as T
    throw error
  }
}

/** Every answer passes the admin's hidden titles and adult setting. */
export async function gql<T>(query: string, variables: Record<string, unknown> = {}, retries = 3, fresh = false): Promise<T> {
  return visible(site(), await query_<T>(query, variables, retries, fresh))
}

export function useAsync<T>(load: () => Promise<T>, deps: unknown[]) {
  const [state, set] = useState<{ data?: T; error?: string; key: string }>({ key: '' })
  const [retry, setRetry] = useState(0)
  const key = JSON.stringify(deps)
  useEffect(() => {
    let live = true
    load().then(
      (data) => live && set({ data, key }),
      (e: Error) => live && set({ error: e.message, key }),
    )
    return () => void (live = false)
  }, [key, retry])
  const fresh = state.key === key
  return {
    data: fresh ? state.data : undefined,
    error: fresh ? state.error : undefined,
    reload: () => (set({ key: '' }), setRetry((n) => n + 1)),
  }
}

export interface HomeData {
  trending: Media[]; season: Media[]; popular: Media[]; top: Media[]; movies: Media[]; upcoming: Media[]
  latest: { episode: number; airingAt: number; media: Media }[]
}

export function fetchHome(): Promise<HomeData> {
  const now = new Date()
  const season = ['WINTER', 'SPRING', 'SUMMER', 'FALL'][Math.floor(now.getMonth() / 3)]
  const list = (alias: string, args: string) =>
    `${alias}: Page(perPage:20){media(type:ANIME,isAdult:false,${args}){${FIELDS}}}`
  const t = Math.floor(now.getTime() / 3_600_000) * 3600 // rounded so the cache key is stable
  const q = `query($season:MediaSeason,$year:Int,$from:Int,$to:Int){
    ${list('trending', 'sort:TRENDING_DESC')}
    ${list('season', 'season:$season,seasonYear:$year,sort:POPULARITY_DESC')}
    ${list('popular', 'sort:POPULARITY_DESC')}
    ${list('top', 'sort:SCORE_DESC')}
    ${list('movies', 'format:MOVIE,sort:POPULARITY_DESC')}
    ${list('upcoming', 'status:NOT_YET_RELEASED,sort:POPULARITY_DESC')}
    latest: Page(perPage:50){airingSchedules(airingAt_greater:$from,airingAt_lesser:$to,sort:TIME_DESC){
      episode airingAt media{${FIELDS} isAdult countryOfOrigin popularity}}}
  }`
  type Raw = Record<string, { media: Media[] }> & {
    latest: { airingSchedules: { episode: number; airingAt: number; media: Media & { isAdult: boolean; countryOfOrigin: string; popularity: number } }[] }
  }
  return gql<Raw>(q, { season, year: now.getFullYear(), from: t - 7 * 86400, to: t }).then((d) => {
    const seen = new Set<number>()
    return {
      trending: d.trending.media, season: d.season.media, popular: d.popular.media,
      top: d.top.media, movies: d.movies.media, upcoming: d.upcoming.media,
      latest: d.latest.airingSchedules
        .filter(({ media: m }) => m.idMal && !m.isAdult && m.countryOfOrigin === 'JP' && m.popularity > 3000 && !seen.has(m.id) && seen.add(m.id))
        .slice(0, 16),
    }
  })
}

export interface Filters { search?: string; genre?: string; format?: string; year?: number; season?: string; status?: string; sort: string }

export function fetchBrowse(f: Filters, page: number, perPage = 30, includeAdult = false) {
  // Only send the filters that are set: AniList treats an explicit null as a filter.
  const vars: Record<string, unknown> = { page, perPage, sort: [f.search ? 'SEARCH_MATCH' : f.sort] }
  if (f.search) vars.search = f.search
  if (f.genre) vars.genre = f.genre
  if (f.format) vars.format = f.format
  if (f.year) vars.year = f.year
  if (f.season) vars.season = f.season
  if (f.status) vars.status = f.status
  const types: Record<string, string> = { page: 'Int', perPage: 'Int', sort: '[MediaSort]', search: 'String', genre: 'String', format: 'MediaFormat', year: 'Int', season: 'MediaSeason', status: 'MediaStatus' }
  const args: Record<string, string> = { sort: 'sort', search: 'search', genre: 'genre', format: 'format', year: 'seasonYear', season: 'season', status: 'status' }
  const decl = Object.keys(vars).map((k) => `$${k}:${types[k]}`).join(',')
  const use = Object.keys(vars).filter((k) => args[k]).map((k) => `${args[k]}:$${k}`).join(',')
  return gql<{ Page: { pageInfo: { hasNextPage: boolean }; media: Media[] } }>(
    `query(${decl}){Page(page:$page,perPage:$perPage){pageInfo{hasNextPage} media(type:ANIME,isAdult:${includeAdult ? 'true' : 'false'},${use}){${FIELDS} isAdult}}}`,
    vars,
  ).then((d) => d.Page)
}

/** One request covers adult and regular titles; the pages ask for age consent from `isAdult`. */
export async function fetchDetail(id: number): Promise<Detail> {
  if (!Number.isInteger(id) || id <= 0 || id > 2_000_000_000) throw new Error('That anime doesn’t exist.')
  try {
    const d = await gql<{ Media: Detail }>(
      `query($id:Int){Media(id:$id,type:ANIME){${FIELDS} isAdult duration trailer{id site} studios(isMain:true){nodes{name}}
        streamingEpisodes{title thumbnail}
        relations{edges{relationType node{id type}}}
        characters(sort:[ROLE,RELEVANCE],perPage:14){nodes{id name{full} image{large}}}
        recommendations(sort:RATING_DESC,perPage:14){nodes{mediaRecommendation{${FIELDS} isAdult}}}}}`,
      { id },
    )
    if (!allowed(site(), d.Media.id, d.Media.isAdult)) throw new Error('This title isn’t available on this site.')
    return d.Media
  } catch (error) {
    if (error instanceof Error && /^not found\.?$/i.test(error.message.trim())) throw new Error('That anime doesn’t exist.')
    throw error
  }
}

/** Search box results. Both lists travel in one request to save the rate limit. */
export async function fetchSearch(search: string): Promise<Media[]> {
  const list = (alias: string, adult: boolean) =>
    `${alias}: Page(perPage:18){media(type:ANIME,isAdult:${adult},search:$search,sort:SEARCH_MATCH){${FIELDS} isAdult}}`
  const d = await gql<Record<'regular' | 'adult', { media: Media[] }>>(`query($search:String){${list('regular', false)} ${list('adult', true)}}`, { search }, 1)
  return [...d.regular.media, ...d.adult.media]
}

/** Follows prequel/sequel links outwards so every season and linked movie is listed in order. */
export async function fetchFranchise(start: Detail): Promise<Media[]> {
  const linked = (r: Relations) =>
    r.edges.filter((e) => e.node.type === 'ANIME' && (e.relationType === 'PREQUEL' || e.relationType === 'SEQUEL')).map((e) => e.node.id)
  const found = new Map<number, Media>([[start.id, start]])
  const seen = new Set([start.id])
  let queue = linked(start.relations)
  for (let depth = 0; depth < 8 && queue.length; depth++) {
    const ids = queue.filter((i) => !seen.has(i))
    if (!ids.length) break
    ids.forEach((i) => seen.add(i))
    const d = await gql<{ Page: { media: (Media & { relations: Relations })[] } }>(
      `query($ids:[Int]){Page(perPage:50){media(id_in:$ids,type:ANIME,isAdult:false){${FIELDS} relations{edges{relationType node{id type}}}}}}`,
      { ids },
    )
    queue = []
    for (const m of d.Page.media) {
      found.set(m.id, m)
      queue.push(...linked(m.relations))
    }
  }
  const when = (m: Media) => (m.startDate.year ?? 9999) * 100 + (m.startDate.month ?? 12)
  return [...found.values()].sort((a, b) => when(a) - when(b))
}

/** Episode number -> title and thumbnail, where AniList has them. */
export function episodeInfo(d: Detail) {
  const parsed = d.streamingEpisodes.flatMap((e) => {
    const m = /^Episode\s+(\d+)\s*(?:[-–:]\s*)?(.*)$/i.exec(e.title)
    return m ? [{ n: Number(m[1]), title: m[2], thumb: e.thumbnail }] : []
  })
  const total = airedCount(d)
  // Later seasons are sometimes numbered continuously (26, 27, …); shift those back to 1.
  const min = Math.min(...parsed.map((p) => p.n))
  const offset = parsed.length && total && Math.max(...parsed.map((p) => p.n)) > total ? min - 1 : 0
  return new Map(parsed.map((p) => [p.n - offset, p]))
}

/** Popular characters (or a name search), used as profile pictures. */
export function fetchCharacters(search: string) {
  const query = search
    ? 'query($s:String){Page(perPage:36){characters(search:$s,sort:FAVOURITES_DESC){id name{full} image{large} media(perPage:5){nodes{isAdult}}}}}'
    : '{Page(perPage:48){characters(sort:FAVOURITES_DESC){id name{full} image{large} media(perPage:5){nodes{isAdult}}}}}'
  return gql<{ Page: { characters: { id: number; name: { full: string }; image: { large: string }; media: { nodes: { isAdult: boolean }[] } }[] } }>(query, search ? { s: search } : {})
    .then((d) => d.Page.characters.filter((c) => !c.image.large.endsWith('default.jpg') && c.media.nodes.some((n) => !n.isAdult)))
}

export interface Airing {
  episode: number; airingAt: number; estimated?: boolean
  media: { id: number; status: string; episodes: number | null; nextAiringEpisode: { episode: number } | null; title: Media['title']; format: string | null; isAdult: boolean; coverImage: { large: string; color: string | null } }
}

/** Every episode airing between two times (seconds). */
export async function fetchSchedule(from: number, to: number): Promise<Airing[]> {
  const all: Airing[] = []
  for (let page = 1; page <= 6; page++) {
    const d = await gql<{ Page: { pageInfo: { hasNextPage: boolean }; airingSchedules: Airing[] } }>(
      `query($from:Int,$to:Int,$page:Int){Page(page:$page,perPage:50){pageInfo{hasNextPage}
        airingSchedules(airingAt_greater:$from,airingAt_lesser:$to,sort:TIME){episode airingAt media{id status episodes nextAiringEpisode{episode} title{romaji english} format isAdult coverImage{large color}}}}}`,
      { from: from - 1, to, page },
    )
    all.push(...d.Page.airingSchedules)
    if (!d.Page.pageInfo.hasNextPage) break
  }
  return all.filter((x) => !x.media.isAdult)
}

const WEEK = 7 * 86400

/** The listed schedule, plus weekly shows that are still running but have no next date yet. */
export async function fetchScheduleWithEstimates(from: number, to: number): Promise<Airing[]> {
  const now = Date.now() / 1000
  const listed = await fetchSchedule(from, to)
  if (to <= now) return listed
  const lastWeek = await fetchSchedule(from - WEEK, to - WEEK)
  const have = new Set(listed.map((x) => x.media.id))
  const guessed = lastWeek
    .filter((x) => x.airingAt <= now && x.media.status === 'RELEASING' && !(x.media.episodes && x.episode >= x.media.episodes) && !x.media.nextAiringEpisode && !have.has(x.media.id))
    .map((x) => ({ ...x, episode: x.episode + 1, airingAt: x.airingAt + WEEK, estimated: true }))
  return [...listed, ...guessed].sort((a, b) => a.airingAt - b.airingAt)
}

/** Latest episode of each of these shows that aired in the last two weeks. */
export async function fetchNewEpisodes(ids: number[]): Promise<{ episode: number; airingAt: number; media: Media }[]> {
  if (!ids.length) return []
  const to = Math.floor(Date.now() / 3_600_000) * 3600 + 3600 // rounded so the cache key is stable
  const all: { episode: number; airingAt: number; media: Media }[] = []
  for (let page = 1; page <= 4; page++) {
    const d = await gql<{ Page: { pageInfo: { hasNextPage: boolean }; airingSchedules: typeof all } }>(
      `query($ids:[Int],$from:Int,$to:Int,$page:Int){Page(page:$page,perPage:50){pageInfo{hasNextPage} airingSchedules(mediaId_in:$ids,airingAt_greater:$from,airingAt_lesser:$to,sort:TIME_DESC){episode airingAt media{${FIELDS} isAdult}}}}`,
      { ids, from: to - 14 * 86400, to, page },
    )
    all.push(...d.Page.airingSchedules)
    if (!d.Page.pageInfo.hasNextPage) break
  }
  const seen = new Set<number>()
  return all.filter((x) => x.airingAt <= Date.now() / 1000 && !x.media.isAdult && !seen.has(x.media.id) && seen.add(x.media.id))
}

export interface ListEntry {
  status: 'CURRENT' | 'PLANNING' | 'COMPLETED' | 'DROPPED' | 'PAUSED' | 'REPEATING'
  progress: number
  media: { id: number; isAdult: boolean; title: Media['title']; coverImage: { extraLarge: string; color: string | null } }
}

/** A public AniList list. No sign-in needed. */
export async function fetchAniListList(userName: string): Promise<ListEntry[]> {
  try {
    const d = await gql<{ MediaListCollection: { lists: { isCustomList: boolean; entries: ListEntry[] }[] } }>(
      `query($userName:String){MediaListCollection(userName:$userName,type:ANIME){lists{isCustomList entries{status progress media{id isAdult title{romaji english} coverImage{extraLarge color}}}}}}`,
      { userName }, 1, true, // an import must see what is on AniList now
    )
    return d.MediaListCollection.lists.filter((l) => !l.isCustomList).flatMap((l) => l.entries)
  } catch (error) {
    if (error instanceof Error && /not found|private/i.test(error.message)) throw new Error('No public AniList list found for that username.')
    throw error
  }
}

/** The titles the admin pinned to the home banner, in their order. */
export async function fetchByIds(ids: number[]): Promise<Media[]> {
  if (!ids.length) return []
  const d = await gql<{ Page: { media: Media[] } }>(`query($ids:[Int]){Page(perPage:20){media(id_in:$ids,type:ANIME,isAdult:false){${FIELDS}}}}`, { ids })
  return ids.flatMap((id) => d.Page.media.filter((m) => m.id === id))
}
