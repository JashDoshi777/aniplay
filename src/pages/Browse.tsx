import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { motion } from 'motion/react'
import { fetchBrowse, useAsync, type Media } from '../lib/anilist'
import { loadIndex, loadedIndex, search } from '../lib/search'
import { useSite } from '../lib/site'
import { allowed } from '../lib/siteConfig'
import { asMedia } from '../lib/media'
import { Card, Failed, Segmented, SkeletonCards } from '../components/Cards'
import { GENRES } from './Home'

type Sort = 'TRENDING_DESC' | 'POPULARITY_DESC' | 'SCORE_DESC' | 'START_DATE_DESC'

// Remembered outside the component, so "back" returns to the same place in the list.
const loadedPages = new Map<string, number>()

export default function Browse() {
  const config = useSite()
  const [params, setParams] = useSearchParams()
  const sort = (params.get('sort') as Sort) || 'POPULARITY_DESC'
  const genre = params.get('genre') ?? ''
  const format = params.get('format') ?? ''
  const year = Number(params.get('year')) || 0
  const season = params.get('season') ?? ''
  const status = params.get('status') ?? ''
  const q = (params.get('q') ?? '').trim()
  const set = (k: string, v: string) => {
    const next = new URLSearchParams(params)
    v ? next.set(k, v) : next.delete(k)
    setParams(next, { replace: true })
  }

  const key = params.toString()
  const [pages, setPages] = useState(() => ({ key, n: loadedPages.get(key) ?? 1 }))
  const n = pages.key === key ? pages.n : (loadedPages.get(key) ?? 1)
  useEffect(() => void loadedPages.set(key, n), [key, n])
  const { data, error, reload } = useAsync(async () => {
    const all = []
    for (let p = 1; p <= n; p++) all.push(await fetchBrowse({ search: q || undefined, sort, genre, format, year, season, status }, p)) // earlier pages come from cache
    return { media: [...new Map(all.flatMap((a) => a.media).map((m) => [m.id, m])).values()], more: all[all.length - 1].pageInfo.hasNextPage }
  }, [key, n])

  // Keep the previous grid on screen while the next page loads.
  const [shown, setShown] = useState<{ key: string; media: Media[]; more: boolean }>()
  useEffect(() => { if (data) setShown({ key, ...data }) }, [data])
  const remote = data ?? (shown?.key === key ? shown : undefined)

  // AniList only matches whole words, so a search leads with the same matches the search box shows.
  const [index, setIndex] = useState(loadedIndex)
  useEffect(() => { if (q) loadIndex().then(setIndex, () => {}) }, [q])
  // The index doesn't know season or status, so those filters use AniList alone.
  const local = q && index && !season && !status
    ? search(index.filter((e) => allowed(config, e.id)), q, 60).filter((e) => (!format || e.format === format) && (!year || e.year === year) && (!genre || e.genres.includes(genre))).map(asMedia)
    : []
  const view = local.length
    ? { media: [...local, ...(remote?.media.filter((m) => !local.some((l) => l.id === m.id)) ?? [])], more: remote?.more ?? false }
    : remote
  const thisYear = new Date().getFullYear()

  return (
    <div className="page">
      <h1 className="title">{q ? `Results for “${q}”` : 'Browse'}</h1>
      <div className="filters">
        {q && <button className="btn glass" onClick={() => set('q', '')}>Clear search</button>}
        {!q && <Segmented id="sort" value={sort} onChange={(v) => set('sort', v)} options={[
          { value: 'TRENDING_DESC', label: 'Trending' }, { value: 'POPULARITY_DESC', label: 'Popular' },
          { value: 'SCORE_DESC', label: 'Top rated' }, { value: 'START_DATE_DESC', label: 'Newest' }]} />}
        <select className="select glass" value={format} onChange={(e) => set('format', e.target.value)} aria-label="Format">
          <option value="">All formats</option><option value="TV">TV</option><option value="MOVIE">Movies</option><option value="OVA">OVA</option><option value="ONA">ONA</option><option value="SPECIAL">Specials</option>
        </select>
        <select className="select glass" value={year || ''} onChange={(e) => set('year', e.target.value)} aria-label="Year">
          <option value="">Any year</option>
          {Array.from({ length: thisYear - 1979 }, (_, i) => thisYear - i).map((y) => <option key={y}>{y}</option>)}
        </select>
        <select className="select glass" value={season} onChange={(e) => set('season', e.target.value)} aria-label="Season">
          <option value="">Any season</option><option value="WINTER">Winter</option><option value="SPRING">Spring</option><option value="SUMMER">Summer</option><option value="FALL">Fall</option>
        </select>
        <select className="select glass" value={status} onChange={(e) => set('status', e.target.value)} aria-label="Status">
          <option value="">Any status</option><option value="RELEASING">Airing</option><option value="FINISHED">Finished</option><option value="NOT_YET_RELEASED">Upcoming</option>
        </select>
      </div>
      <div className="chips flush">
        {['', ...GENRES].map((g) => <button key={g} className={g === genre ? 'chip glass on' : 'chip glass'} onClick={() => set('genre', g)}>{g || 'All genres'}</button>)}
      </div>
      {error && !local.length && <Failed message={error} retry={reload} />}
      <div className="grid">
        {view?.media.map((m, i) => (
          <motion.div key={m.id} initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: (i % 30) * 0.018 }}><Card media={m} /></motion.div>
        ))}
        {!view && !error && <SkeletonCards n={18} />}
      </div>
      {view && !view.media.length && <p className="empty">Nothing matches these filters.</p>}
      {view?.more && !error && (
        <div className="center"><button className="btn glass" disabled={!data} onClick={() => setPages({ key, n: n + 1 })}>{data ? 'Load more' : 'Loading…'}</button></div>
      )}
    </div>
  )
}
