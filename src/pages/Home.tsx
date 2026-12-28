import { useEffect, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { Info, Play, Plus, Check, Star, X } from 'lucide-react'
import { airedCount, fetchBrowse, fetchByIds, fetchHome, formatName, plain, titleOf, useAsync, type Media } from '../lib/anilist'
import { history, marks, myList, profile, removeHistory, toggleList, watched, type Progress } from '../lib/store'
import Confirm from '../components/Confirm'
import { nextEpisode, useNewEpisodes } from '../lib/library'
import { loadIndex, loadedIndex } from '../lib/search'
import { recommend } from '../lib/recommend'
import { asMedia } from '../lib/media'
import Schedule from '../components/Schedule'
import { useSite } from '../lib/site'
import { allowed, type Section } from '../lib/siteConfig'
import { Countdown } from '../components/Countdown'
import { Card, Failed, Img, Rail, Segmented, SkeletonCards } from '../components/Cards'

export const GENRES = ['Action', 'Adventure', 'Comedy', 'Drama', 'Fantasy', 'Romance', 'Sci-Fi', 'Slice of Life', 'Mystery', 'Supernatural', 'Sports', 'Psychological', 'Horror', 'Thriller', 'Mecha', 'Music']

export const saveable = (m: Media) => ({ id: m.id, title: titleOf(m), cover: m.coverImage.extraLarge, color: m.coverImage.color })

function Hero({ items }: { items: Media[] }) {
  const [i, setI] = useState(0)
  const [hover, setHover] = useState(false)
  const list = myList.use()
  useEffect(() => {
    if (hover || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const t = setTimeout(() => setI((n) => (n + 1) % items.length), 7000)
    return () => clearTimeout(t)
  }, [i, hover, items.length])
  const m = items[i] ?? items[0]
  if (!m) return null
  const saved = list.some((x) => x.id === m.id)
  return (
    <section className="hero" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      <AnimatePresence initial={false}>
        <motion.div key={m.id} className="hero-bg" initial={{ opacity: 0, scale: 1.08 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.9 }}
          style={{ '--wide': `url("${m.bannerImage ?? m.coverImage.extraLarge}")`, '--tall': `url("${m.coverImage.extraLarge}")` } as CSSProperties} />
      </AnimatePresence>
      <AnimatePresence mode="wait">
        <motion.div key={m.id} className="hero-body" initial="out" animate="in" exit="out" variants={{ in: { transition: { staggerChildren: 0.06 } }, out: {} }}>
          {[
            <span className="chip glass-dark" key="a">#{i + 1} Trending</span>,
            <h1 key="b">{titleOf(m)}</h1>,
            <div className="meta" key="c">
              {m.averageScore && <span><Star size={14} fill="currentColor" /> {(m.averageScore / 10).toFixed(1)}</span>}
              <span>{formatName(m.format)}</span><span>{m.seasonYear}</span><span>{m.genres.slice(0, 3).join(' · ')}</span>
              {m.nextAiringEpisode && <span><Countdown airingAt={m.nextAiringEpisode.airingAt} prefix={`Episode ${m.nextAiringEpisode.episode} in `} done={`Episode ${m.nextAiringEpisode.episode} aired`} /></span>}
            </div>,
            <p key="d">{plain(m.description)}</p>,
            <div className="actions" key="e">
              <Link to={`/watch/${m.id}/${nextEpisode(m.id, airedCount(m))}`} className="btn primary"><Play size={17} fill="currentColor" /> Play</Link>
              <Link to={`/anime/${m.id}`} className="btn glass-dark"><Info size={17} /> Details</Link>
              <button className="btn round glass-dark" onClick={() => toggleList(saveable(m))} aria-label={saved ? 'Remove from My List' : 'Add to My List'}>
                {saved ? <Check size={19} /> : <Plus size={19} />}
              </button>
            </div>,
          ].map((child, n) => (
            <motion.div key={n} variants={{ out: { opacity: 0, y: 18 }, in: { opacity: 1, y: 0 } }}>{child}</motion.div>
          ))}
        </motion.div>
      </AnimatePresence>
      <div className="hero-thumbs">
        {items.map((x, n) => (
          <button key={x.id} className={n === i ? 'on' : ''} onClick={() => setI(n)} aria-label={titleOf(x)}>
            <Img src={x.coverImage.large} color={x.coverImage.color} />
          </button>
        ))}
      </div>
    </section>
  )
}

function ByGenre() {
  const [genre, setGenre] = useState(GENRES[0])
  const { data, error, reload } = useAsync(() => fetchBrowse({ genre, sort: 'POPULARITY_DESC' }, 1, 20), [genre])
  return (
    <div className="genre-block">
      <div className="section-head pad"><h2>Explore by genre</h2></div>
      <div className="chips">
        {GENRES.map((g) => (
          <motion.button key={g} whileTap={{ scale: 0.92 }} className={g === genre ? 'chip glass on' : 'chip glass'} onClick={() => setGenre(g)}>{g}</motion.button>
        ))}
      </div>
      {error ? <Failed message={error} retry={reload} /> : (
        <Rail key={genre} title={`Popular in ${genre}`} to={`/browse?genre=${encodeURIComponent(genre)}`}>
          {data ? data.media.map((m) => <Card key={m.id} media={m} />) : <SkeletonCards />}
        </Rail>
      )}
    </div>
  )
}

function NewForYou() {
  const fresh = useNewEpisodes()
  if (!fresh.length) return null
  return (
    <Rail title="New episodes for you" to="/list">
      {fresh.map((x) => <Card key={x.media.id} media={x.media} badge={`New EP ${x.episode}`} />)}
    </Rail>
  )
}

function ForYou() {
  const list = myList.use(), hist = history.use(), me = profile.use()
  const config = useSite()
  const [index, setIndex] = useState(loadedIndex)
  useEffect(() => { loadIndex().then(setIndex, () => {}) }, [])
  if (!index) return null
  const dropped = list.filter((x) => x.status === 'dropped').map((x) => x.id)
  const seen = [...new Set([...list.map((x) => x.id), ...Object.values(hist).map((p) => p.id)])]
  const { picks, genres } = recommend(index.filter((e) => allowed(config, e.id)), { favourites: me.genres, liked: seen.filter((id) => !dropped.includes(id)), dropped, seen })
  if (!picks.length) return null
  return (
    <Rail title={`For you · ${genres.join(', ')}`}>
      {picks.map((e) => <Card key={e.id} media={asMedia(e)} />)}
    </Rail>
  )
}

export default function Home() {
  const { data, error, reload } = useAsync(fetchHome, [])
  const [tab, setTab] = useState<'trending' | 'popular' | 'top'>('trending')
  const hist = history.use()
  watched.use()
  marks.use()
  const config = useSite()
  const [dropping, setDropping] = useState<Progress | null>(null)
  const show = (s: Section) => !config.hiddenSections.includes(s)
  const pins = config.featured.map((f) => f.id)
  const { data: pinned } = useAsync(() => fetchByIds(pins), [pins.join()])
  const resume = Object.values(hist).sort((a, b) => b.at - a.at).slice(0, 12)

  if (error) return <Failed message={error} retry={reload} />
  if (!data) return <><div className="hero skeleton" /><div className="section"><div className="rail"><SkeletonCards /></div></div></>

  return (
    <>
      <Hero items={[...new Map([...(pinned ?? []), ...data.trending.filter((m) => m.bannerImage)].map((m) => [m.id, m])).values()].slice(0, 6)} />

      {show('continue') && resume.length > 0 && (
        <Rail title="Continue watching">
          {resume.map((p) => (
            <div key={p.id} className="resume-item">
              <Link to={p.duration && p.position / p.duration > 0.9 ? `/anime/${p.id}` : `/watch/${p.id}/${p.ep}`} className="resume glass">
                <Img src={p.cover} color={p.color} />
                <div>
                  <strong>{p.title}</strong>
                  <small>Episode {p.ep}</small>
                  <span className="progress"><i style={{ width: `${p.duration ? (p.position / p.duration) * 100 : 0}%` }} /></span>
                </div>
                <Play size={16} fill="currentColor" />
              </Link>
              <button className="resume-x" onClick={() => setDropping(p)} aria-label={`Remove ${p.title} from Continue watching`}><X size={14} strokeWidth={2.6} /></button>
            </div>
          ))}
        </Rail>
      )}

      <AnimatePresence>
        {dropping && (
          <Confirm title="Remove from Continue watching?" message={`${dropping.title} will leave this row. Episodes you finished stay marked as watched.`}
            action="Remove" onConfirm={() => removeHistory(dropping.id)} onClose={() => setDropping(null)} />
        )}
      </AnimatePresence>

      {show('newForYou') && <NewForYou />}
      {show('forYou') && <ForYou />}

      {show('top10') && <section className="section">
        <div className="section-head">
          <h2>Top 10</h2>
          <Segmented id="top10" value={tab} onChange={setTab} options={[{ value: 'trending', label: 'Today' }, { value: 'popular', label: 'Most watched' }, { value: 'top', label: 'Top rated' }]} />
        </div>
        <motion.div className="rail top10" key={tab} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }}>
          {data[tab].slice(0, 10).map((m, i) => (
            <div className="ranked" key={m.id}><span className="num">{i + 1}</span><Card media={m} /></div>
          ))}
        </motion.div>
      </section>}

      {show('latest') && data.latest.length > 0 && (
        <Rail title="New episodes">
          {data.latest.map((l) => <Card key={l.media.id} media={l.media} badge={`EP ${l.episode}`} />)}
        </Rail>
      )}
      {show('trending') && <Rail title="Trending now" to="/browse?sort=TRENDING_DESC">{data.trending.map((m) => <Card key={m.id} media={m} />)}</Rail>}
      {show('season') && <Rail title="Popular this season">{data.season.map((m) => <Card key={m.id} media={m} />)}</Rail>}
      {show('airing') && config.features.schedule && <section className="section pad">
        <div className="section-head flush"><h2>Airing next</h2><Link to="/schedule" className="see-all">Full schedule</Link></div>
        <Schedule preview />
      </section>}
      {show('genres') && <ByGenre />}
      {show('popular') && <Rail title="All-time favourites" to="/browse?sort=POPULARITY_DESC">{data.popular.map((m) => <Card key={m.id} media={m} />)}</Rail>}
      {show('top') && <Rail title="Highest rated" to="/browse?sort=SCORE_DESC">{data.top.map((m) => <Card key={m.id} media={m} />)}</Rail>}
      {show('movies') && <Rail title="Movie night" to="/browse?format=MOVIE">{data.movies.map((m) => <Card key={m.id} media={m} />)}</Rail>}
      {show('upcoming') && <Rail title="Coming soon">{data.upcoming.map((m) => <Card key={m.id} media={m} badge="Soon" />)}</Rail>}
    </>
  )
}
