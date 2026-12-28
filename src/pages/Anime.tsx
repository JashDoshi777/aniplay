import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Link, useParams } from 'react-router-dom'
import { Check, Clapperboard, Play, Plus, Star } from 'lucide-react'
import { airedCount, fetchDetail, fetchFranchise, formatName, plain, titleOf, useAsync, type Detail, type Media } from '../lib/anilist'
import { history, marks, myList, setStatus, STATUSES, toggleList, watched, type Status } from '../lib/store'
import { nextEpisode } from '../lib/library'
import Sheet from '../components/Sheet'
import { useSite } from '../lib/site'
import { Card, Failed, Img, Rail } from '../components/Cards'
import Episodes from '../components/Episodes'
import { NextEpisode } from '../components/Countdown'
import { saveable } from './Home'
import AgeGate from '../components/AgeGate'

// Defined outside the component so React calls it only when the element appears.
const showCurrent = (el: HTMLAnchorElement | null) => { if (el) el.parentElement!.scrollLeft = el.offsetLeft - 40 }

export function Seasons({ anime }: { anime: Detail }) {
  const { data, error, reload } = useAsync(() => fetchFranchise(anime), [anime.id])
  if (error) return <Failed message={`Couldn't load other seasons. ${error}`} retry={reload} />
  if (!data) return <div className="section pad"><div className="skeleton season-wait" /></div>
  if (data.length < 2) return null
  // Only real series count as seasons; "Part 2" releases stay with their season.
  let season = 0
  const label = (m: Media) => {
    const series = m.format === 'TV' || (m.format === 'ONA' && (m.episodes ?? 2) > 1)
    if (!series) return formatName(m.format)
    const part = /\b(?:part|cour)\s*([2-9])\b/i.exec(titleOf(m))?.[1]
    return part && season ? `Season ${season} · Part ${part}` : `Season ${++season}`
  }
  return (
    <Rail title="Seasons & movies" className="seasons">
      {data.map((m) => (
        <Link key={m.id} to={`/anime/${m.id}`} className={m.id === anime.id ? 'season glass on' : 'season glass'}
          ref={m.id === anime.id ? showCurrent : undefined}>
          <Img src={m.coverImage.large} color={m.coverImage.color} />
          <div>
            <em>{label(m)}</em>
            <strong>{titleOf(m)}</strong>
            <small>{[m.startDate.year ?? 'TBA', m.status === 'NOT_YET_RELEASED' ? 'Upcoming' : `${airedCount(m) || '?'} ep`].join(' · ')}</small>
          </div>
        </Link>
      ))}
    </Rail>
  )
}

export default function Anime() {
  const id = Number(useParams().id)
  const { data: m, error, reload } = useAsync(() => fetchDetail(id), [id])
  const [consent, setConsent] = useState(false)
  const [more, setMore] = useState(false)
  const list = myList.use()
  const progress = history.use()[id]
  watched.use()
  marks.use()
  const [trailer, setTrailer] = useState(false)
  const { features } = useSite()

  if (error) return <Failed message={error} retry={reload} />
  if (!m) return <><div className="hero skeleton" /><div className="page"><div className="skeleton line" /></div></>
  if (m.isAdult && !consent) return <AgeGate onContinue={() => setConsent(true)} />

  const entry = list.find((x) => x.id === m.id)
  const saved = !!entry
  const total = airedCount(m)
  const recs = m.recommendations.nodes.flatMap((r) => (r.mediaRecommendation && !r.mediaRecommendation.isAdult ? [r.mediaRecommendation] : []))
  const next = m.nextAiringEpisode
  const resume = total > 0 ? nextEpisode(m.id, total) : 1
  const video = m.trailer?.site === 'youtube' && /^[\w-]{6,20}$/.test(m.trailer.id) ? m.trailer.id : null

  return (
    <>
      <div className="backdrop">
        <div className="backdrop-blur" style={{ backgroundImage: `url(${m.coverImage.extraLarge})` }} />
        <div className="backdrop-art" style={{ backgroundImage: `url(${m.bannerImage ?? m.coverImage.extraLarge})` }} />
      </div>
      <div className="detail">
        <motion.div className="detail-cover" initial={{ opacity: 0, y: 40, scale: 0.92 }} animate={{ opacity: 1, y: 0, scale: 1 }}>
          <Img src={m.coverImage.extraLarge} color={m.coverImage.color} alt={titleOf(m)} />
        </motion.div>
        <div className="detail-info glass">
          <h1>{titleOf(m)}</h1>
          {m.title.english && m.title.english !== m.title.romaji && <h4>{m.title.romaji}</h4>}
          <div className="meta">
            {m.averageScore && <span className="score"><Star size={14} fill="currentColor" /> {(m.averageScore / 10).toFixed(1)}</span>}
            <span>{formatName(m.format)}</span>
            {(m.seasonYear ?? m.startDate.year) && <span>{m.seasonYear ?? m.startDate.year}</span>}
            {total > 0 && <span>{total} ep</span>}
            {m.duration && <span>{m.duration} min</span>}
            {m.studios.nodes[0] && <span>{m.studios.nodes[0].name}</span>}
          </div>
          <div className="chips flush wrap">{m.genres.map((g) => <Link key={g} className="chip glass" to={`/browse?genre=${encodeURIComponent(g)}`}>{g}</Link>)}</div>
          <p className={more ? 'synopsis open' : 'synopsis'}>{plain(m.description) || 'No description yet.'}</p>
          <button className="link" onClick={() => setMore(!more)}>{more ? 'Show less' : 'Read more'}</button>
          {next && <NextEpisode episode={next.episode} airingAt={next.airingAt} />}
          <div className="actions">
            {total > 0 && <Link to={`/watch/${m.id}/${resume}`} className="btn primary"><Play size={17} fill="currentColor" /> {progress || resume > 1 ? `Resume episode ${resume}` : 'Play'}</Link>}
            <button className="btn glass" onClick={() => toggleList(saveable(m))}>{saved ? <Check size={17} /> : <Plus size={17} />} {saved ? 'In My List' : 'My List'}</button>
            {entry && (
              <select className="select glass status" value={entry.status ?? 'planning'} onChange={(e) => setStatus(m.id, e.target.value as Status)} aria-label="List status">
                {STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            )}
            {video && features.trailers && <button className="btn glass" onClick={() => setTrailer(true)}><Clapperboard size={17} /> Trailer</button>}
          </div>
        </div>
      </div>

      <AnimatePresence>
        {trailer && video && (
          <Sheet title={`${titleOf(m)} trailer`} onClose={() => setTrailer(false)}>
            <div className="trailer">
              <iframe src={`https://www.youtube-nocookie.com/embed/${video}?autoplay=1&playsinline=1`} title={`${titleOf(m)} trailer`}
                allow="autoplay; fullscreen; encrypted-media" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
            </div>
          </Sheet>
        )}
      </AnimatePresence>

      <Seasons anime={m} />
      <section className="section pad">
        <div className="section-head flush"><h2>Episodes</h2></div>
        <Episodes key={m.id} anime={m} />
      </section>

      {m.characters.nodes.length > 0 && (
        <Rail title="Characters">
          {m.characters.nodes.map((c) => <div className="person" key={c.id}><Img src={c.image.large} /><span>{c.name.full}</span></div>)}
        </Rail>
      )}
      {recs.length > 0 && <Rail title="More like this">{recs.map((r) => <Card key={r.id} media={r} />)}</Rail>}
    </>
  )
}
