import { useLayoutEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Link, useParams } from 'react-router-dom'
import { Check, ChevronDown, CalendarPlus, Clapperboard, Play, Plus, Share, Star, Trash2 } from 'lucide-react'
import { airedCount, fetchDetail, fetchFranchise, formatName, plain, titleOf, useAsync, type Detail, type Media } from '../lib/anilist'
import { history, marks, myList, setStatus, STATUSES, toggleList, watched } from '../lib/store'
import { nextEpisode } from '../lib/library'
import { timeLeft, watchedShare } from '../lib/progress'
import { share } from '../lib/share'
import { flightTo, land } from '../lib/flight'
import { calendarFile } from '../lib/calendar'
import { download } from '../lib/download'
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
  const [listMenu, setListMenu] = useState(false)
  const { features } = useSite()
  const [arriving] = useState(() => flightTo(`/anime/${id}`))
  const cover = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => { if (cover.current) land(cover.current) }, [!!m, consent])

  if (error) return <Failed message={error} retry={reload} />
  if (!m) return arriving
    ? <div className="detail"><div className="detail-cover" ref={(el) => { if (el) land(el) }}><img src={arriving.src} alt="" /></div><div className="detail-info"><div className="skeleton line" /></div></div>
    : <><div className="hero skeleton" /><div className="page"><div className="skeleton line" /></div></>
  if (m.isAdult && !consent) return <AgeGate onContinue={() => setConsent(true)} />

  const entry = list.find((x) => x.id === m.id)
  const saved = !!entry
  const total = airedCount(m)
  const recs = m.recommendations.nodes.flatMap((r) => (r.mediaRecommendation && !r.mediaRecommendation.isAdult ? [r.mediaRecommendation] : []))
  const next = m.nextAiringEpisode
  const resume = total > 0 ? nextEpisode(m.id, total) : 1
  const started = progress && progress.ep === resume && timeLeft(progress) ? progress : null
  const video = m.trailer?.site === 'youtube' && /^[\w-]{6,20}$/.test(m.trailer.id) ? m.trailer.id : null

  return (
    <>
      <div className="backdrop">
        <div className="backdrop-blur" style={{ backgroundImage: `url(${m.coverImage.extraLarge})` }} />
        <div className="backdrop-art" style={{ backgroundImage: `url(${m.bannerImage ?? m.coverImage.extraLarge})` }} />
      </div>
      <div className="detail">
        <motion.div ref={cover} className="detail-cover" initial={arriving ? false : { opacity: 0, y: 40, scale: 0.92 }} animate={{ opacity: 1, y: 0, scale: 1 }}>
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
          {next && next.airingAt > Date.now() / 1000 && (
            <button className="link remind" onClick={() => download(`aniplay-episode-${next.episode}.ics`, 'text/calendar', calendarFile([{ id: m.id, episode: next.episode, title: titleOf(m), airingAt: next.airingAt, minutes: m.duration ?? undefined }], location.origin))}>
              <CalendarPlus size={15} /> Add to calendar
            </button>
          )}
          <div className="actions">
            {total > 0 && (
              <div className="play-block">
                <Link to={`/watch/${m.id}/${resume}`} className="btn primary"><Play size={17} fill="currentColor" /> {progress || resume > 1 ? `Resume episode ${resume}` : 'Play'}</Link>
                {started && (
                  <div className="play-progress">
                    <span className="progress"><i style={{ width: `${watchedShare(started) * 100}%` }} /></span>
                    <small>{timeLeft(started)}</small>
                  </div>
                )}
              </div>
            )}
            {entry
              ? <button className="btn glass" onClick={() => setListMenu(true)} aria-haspopup="dialog"><Check size={17} /> {STATUSES.find((s) => s.value === (entry.status ?? 'planning'))?.label} <ChevronDown size={15} /></button>
              : <button className="btn glass" onClick={() => toggleList(saveable(m))}><Plus size={17} /> My List</button>}
            {video && features.trailers && <button className="btn glass" onClick={() => setTrailer(true)}><Clapperboard size={17} /> Trailer</button>}
            <button className="btn glass" onClick={() => share(titleOf(m), `${location.origin}/anime/${m.id}`)}><Share size={17} /> Share</button>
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

      <AnimatePresence>
        {listMenu && entry && (
          <Sheet title="My List" onClose={() => setListMenu(false)}>
            <div className="sheet-rows">
              {STATUSES.map((s) => {
                const on = (entry.status ?? 'planning') === s.value
                return <button key={s.value} className="sheet-row" aria-pressed={on} onClick={() => { setStatus(m.id, s.value); setListMenu(false) }}>{s.label} {on && <Check size={18} className="end" />}</button>
              })}
              <button className="sheet-row danger" onClick={() => { toggleList(saveable(m)); setListMenu(false) }}><Trash2 size={17} /> Remove from My List</button>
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
