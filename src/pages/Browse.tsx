import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { SlidersHorizontal, X } from 'lucide-react'
import Sheet from '../components/Sheet'
import { fetchBrowse, useAsync, type Media } from '../lib/anilist'
import { loadIndex, loadedIndex, search } from '../lib/search'
import { useSite } from '../lib/site'
import { allowed } from '../lib/siteConfig'
import { asMedia } from '../lib/media'
import { Card, Failed, Segmented, SkeletonCards } from '../components/Cards'
import { GENRES } from './Home'

type Sort = 'TRENDING_DESC' | 'POPULARITY_DESC' | 'SCORE_DESC' | 'START_DATE_DESC'

const FORMATS: Record<string, string> = { TV: 'TV', MOVIE: 'Movies', OVA: 'OVA', ONA: 'ONA', SPECIAL: 'Specials' }
const SEASONS: Record<string, string> = { WINTER: 'Winter', SPRING: 'Spring', SUMMER: 'Summer', FALL: 'Fall' }
const STATES: Record<string, string> = { RELEASING: 'Airing', FINISHED: 'Finished', NOT_YET_RELEASED: 'Upcoming' }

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
  const [filtering, setFiltering] = useState(false)
  const active = [
    { key: 'genre', label: genre }, { key: 'format', label: FORMATS[format] }, { key: 'year', label: year ? String(year) : '' },
    { key: 'season', label: SEASONS[season] }, { key: 'status', label: STATES[status] },
  ].filter((f) => f.label)
  const reset = () => {
    const next = new URLSearchParams(params)
    for (const k of ['genre', 'format', 'year', 'season', 'status']) next.delete(k)
    setParams(next, { replace: true })
  }
  const choices = (map: Record<string, string>) => Object.entries(map).map(([v, label]) => <option key={v} value={v}>{label}</option>)

  return (
    <div className="page">
      <h1 className="title">{q ? `Results for “${q}”` : 'Browse'}</h1>
      <div className="filters">
        {q && <button className="btn glass" onClick={() => set('q', '')}>Clear search</button>}
        {!q && <Segmented id="sort" value={sort} onChange={(v) => set('sort', v)} options={[
          { value: 'TRENDING_DESC', label: 'Trending' }, { value: 'POPULARITY_DESC', label: 'Popular' },
          { value: 'SCORE_DESC', label: 'Top rated' }, { value: 'START_DATE_DESC', label: 'Newest' }]} />}
        <button className="btn glass filter-btn" onClick={() => setFiltering(true)} aria-haspopup="dialog">
          <SlidersHorizontal size={16} /> Filters {active.length > 0 && <b>{active.length}</b>}
        </button>
      </div>
      {active.length > 0 && (
        <div className="chips flush wrap">
          {active.map((f) => <button key={f.key} className="chip glass on" onClick={() => set(f.key, '')} aria-label={`Remove filter ${f.label}`}>{f.label} <X size={13} /></button>)}
          <button className="link" onClick={reset}>Reset</button>
        </div>
      )}
      <AnimatePresence>
        {filtering && (
          <Sheet title="Filters" onClose={() => setFiltering(false)}>
            <div className="filter-sheet">
              <label>Format<select className="select glass" value={format} onChange={(e) => set('format', e.target.value)}><option value="">All formats</option>{choices(FORMATS)}</select></label>
              <label>Year<select className="select glass" value={year || ''} onChange={(e) => set('year', e.target.value)}>
                <option value="">Any year</option>
                {Array.from({ length: thisYear - 1979 }, (_, i) => thisYear - i).map((y) => <option key={y}>{y}</option>)}
              </select></label>
              <label>Season<select className="select glass" value={season} onChange={(e) => set('season', e.target.value)}><option value="">Any season</option>{choices(SEASONS)}</select></label>
              <label>Status<select className="select glass" value={status} onChange={(e) => set('status', e.target.value)}><option value="">Any status</option>{choices(STATES)}</select></label>
              <div className="chips flush wrap">
                {['', ...GENRES].map((g) => <button key={g} className={g === genre ? 'chip glass on' : 'chip glass'} aria-pressed={g === genre} onClick={() => set('genre', g)}>{g || 'All genres'}</button>)}
              </div>
            </div>
            <div className="sheet-foot">
              <button className="btn glass" disabled={!active.length} onClick={reset}>Reset</button>
              <button className="btn primary" onClick={() => setFiltering(false)}>Show results</button>
            </div>
          </Sheet>
        )}
      </AnimatePresence>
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
