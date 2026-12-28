import { useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion } from 'motion/react'
import { ChevronLeft, ChevronRight, Info, MoreHorizontal, Play, Plus, Share, Star, Trash2 } from 'lucide-react'
import { airedCount, formatName, titleOf, type Media } from '../lib/anilist'
import { openMenu, useLongPress } from '../lib/menu'
import { nextEpisode } from '../lib/library'
import { myList, toggleList } from '../lib/store'
import { share } from '../lib/share'
import { takeOff } from '../lib/flight'
import { Countdown } from './Countdown'

export function Img({ src, color, alt = '' }: { src: string; color?: string | null; alt?: string }) {
  const [state, setState] = useState({ src: '', ok: false })
  const current = state.src === src ? state : undefined
  return (
    <span className="img" style={{ background: color ?? undefined }}>
      {src && !(current && !current.ok) && (
        <img src={src} alt={alt} loading="lazy" decoding="async" className={current?.ok ? 'in' : ''}
          onLoad={() => setState({ src, ok: true })} onError={() => setState({ src, ok: false })} />
      )}
    </span>
  )
}

export function Card({ media: m, badge }: { media: Media; badge?: string }) {
  const navigate = useNavigate()
  const poster = useRef<HTMLDivElement>(null)
  const menu = () => {
    const aired = airedCount(m), saved = myList.get().some((x) => x.id === m.id)
    openMenu(titleOf(m), [
      ...(aired ? [{ label: 'Play', icon: <Play size={18} />, run: () => navigate(`/watch/${m.id}/${nextEpisode(m.id, aired)}`) }] : []),
      { label: saved ? 'Remove from My List' : 'Add to My List', icon: saved ? <Trash2 size={18} /> : <Plus size={18} />, run: () => toggleList({ id: m.id, title: titleOf(m), cover: m.coverImage.extraLarge, color: m.coverImage.color }) },
      { label: 'Details', icon: <Info size={18} />, run: () => navigate(`/anime/${m.id}`) },
      { label: 'Share', icon: <Share size={18} />, run: () => void share(titleOf(m), `${location.origin}/anime/${m.id}`) },
    ])
  }
  const hold = useLongPress(menu)
  return (
    <div className="card">
    <Link to={`/anime/${m.id}`} className="holdable" {...hold} onClick={() => takeOff(m.id, poster.current)}>
      <motion.div ref={poster} className="poster" whileHover={{ y: -6 }} whileTap={{ scale: 0.98 }}>
        <Img src={m.coverImage.extraLarge} color={m.coverImage.color} alt={titleOf(m)} />
        {badge && <span className="badge glass-dark">{badge}</span>}
        {m.averageScore && <span className="rating glass-dark"><Star size={11} fill="currentColor" />{(m.averageScore / 10).toFixed(1)}</span>}
        {m.nextAiringEpisode && (
          <span className="airing glass-dark">
            <Countdown airingAt={m.nextAiringEpisode.airingAt} short prefix={`Ep ${m.nextAiringEpisode.episode} in `} done={`Ep ${m.nextAiringEpisode.episode} aired`} />
          </span>
        )}
        <span className="hover-play"><i><Play size={22} fill="currentColor" /></i></span>
      </motion.div>
      <h3>{titleOf(m)}</h3>
      <p>{[formatName(m.format), m.seasonYear ?? m.startDate.year, m.genres[0]].filter(Boolean).join(' · ')}</p>
    </Link>
    <button className="card-more" onClick={menu} aria-label={`More options for ${titleOf(m)}`}><MoreHorizontal size={16} /></button>
    </div>
  )
}

export function Rail({ title, to, children, className = '' }: { title: string; to?: string; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const scroll = (dir: number) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.85, behavior: 'smooth' })
  return (
    <motion.section className={`section ${className}`} initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-60px' }}>
      <div className="section-head">
        <h2>{title}</h2>
        {to && <Link to={to} className="see-all">See all <ChevronRight size={15} /></Link>}
        <div className="arrows">
          <button className="icon-btn glass" onClick={() => scroll(-1)} aria-label="Scroll left"><ChevronLeft size={18} /></button>
          <button className="icon-btn glass" onClick={() => scroll(1)} aria-label="Scroll right"><ChevronRight size={18} /></button>
        </div>
      </div>
      <div className="rail" ref={ref}>{children}</div>
    </motion.section>
  )
}

export const SkeletonCards = ({ n = 8 }) => <>{Array.from({ length: n }, (_, i) => <div key={i} className="card"><div className="poster skeleton" /></div>)}</>

export function Failed({ message, retry }: { message: string; retry: () => void }) {
  return <div className="failed glass"><p>{message}</p><button className="btn primary" onClick={retry}>Try again</button></div>
}

export function Segmented<T extends string>({ id, value, options, onChange }: { id: string; value: T; options: { value: T; label: string; disabled?: boolean }[]; onChange: (v: T) => void }) {
  return (
    <div className="segmented">
      {options.map((o) => (
        <button key={o.value} disabled={o.disabled} className={o.value === value ? 'on' : ''} onClick={() => onChange(o.value)}>
          {o.value === value && <motion.span layoutId={id} className="seg-pill" />}
          <span>{o.label}</span>
        </button>
      ))}
    </div>
  )
}
