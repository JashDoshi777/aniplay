import { useEffect, useMemo, useState, type ComponentProps } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Check, CheckCheck, Play, RotateCcw, Share } from 'lucide-react'
import { airedCount, episodeInfo, titleOf, type Detail } from '../lib/anilist'
import { isWatched, marks, setWatched, watched } from '../lib/store'
import { openMenu, useLongPress } from '../lib/menu'
import { share } from '../lib/share'
import { Img } from './Cards'

const SIZE = 50

function Holdable({ onHold, ...props }: ComponentProps<typeof Link> & { onHold: () => void }) {
  return <Link {...props} {...useLongPress(onHold)} />
}

export default function Episodes({ anime, current, compact }: { anime: Detail; current?: number; compact?: boolean }) {
  const total = airedCount(anime)
  const info = useMemo(() => episodeInfo(anime), [anime])
  const navigate = useNavigate()
  const seen = watched.use()
  marks.use()
  const [page, setPage] = useState(() => Math.floor(((current ?? 1) - 1) / SIZE))
  const [jump, setJump] = useState('')
  const [newest, setNewest] = useState(false)
  const [marking, setMarking] = useState(false)
  const [confirming, setConfirming] = useState(false)
  useEffect(() => { if (current) setPage(Math.floor((current - 1) / SIZE)) }, [current])

  if (!total) return <p className="empty">No episodes have aired yet.</p>
  const pages = Math.ceil(total / SIZE)
  const safe = Math.min(page, pages - 1)
  const wanted = Number(jump)
  let list = wanted ? (wanted >= 1 && wanted <= total ? [wanted] : [])
    : Array.from({ length: Math.min(SIZE, total - safe * SIZE) }, (_, i) => safe * SIZE + i + 1)
  if (newest) list = [...list].reverse()
  const rich = info.size > 0 && !compact
  const all = () => Array.from({ length: total }, (_, i) => i + 1)
  const menu = (n: number) => {
    const done = isWatched(anime.id, n)
    openMenu(`Episode ${n}`, [
      { label: 'Play', icon: <Play size={18} />, run: () => navigate(`/watch/${anime.id}/${n}`, { replace: current !== undefined }) },
      { label: done ? 'Mark not watched' : 'Mark watched', icon: done ? <RotateCcw size={18} /> : <Check size={18} />, run: () => setWatched(anime.id, [n], !done) },
      ...(n > 1 ? [{ label: `Mark 1 to ${n} watched`, icon: <CheckCheck size={18} />, run: () => setWatched(anime.id, all().slice(0, n), true) }] : []),
      { label: 'Share', icon: <Share size={18} />, run: () => void share(`${titleOf(anime)}, episode ${n}`, `${location.origin}/watch/${anime.id}/${n}`) },
    ])
  }

  return (
    <div className="episodes">
      <div className="ep-tools">
        {pages > 1 && (
          <select className="select glass" value={safe} onChange={(e) => { setPage(Number(e.target.value)); setJump('') }} aria-label="Episode range">
            {Array.from({ length: pages }, (_, i) => <option key={i} value={i}>Episodes {i * SIZE + 1}–{Math.min((i + 1) * SIZE, total)}</option>)}
          </select>
        )}
        {total > 12 && <input className="select glass" inputMode="numeric" placeholder="Go to episode…" value={jump} onChange={(e) => setJump(e.target.value.replace(/\D/g, ''))} />}
        <button className="select glass" onClick={() => setNewest((v) => !v)}>{newest ? 'Newest first' : 'Oldest first'}</button>
        <button className={marking ? 'select glass on' : 'select glass'} aria-pressed={marking} onClick={() => { setMarking(!marking); setConfirming(false) }}>{marking ? 'Done marking' : 'Mark watched'}</button>
      </div>
      {marking && (
        <div className="ep-tools mark-tools">
          <span>Tap episodes to mark them.</span>
          <button className="select glass" onClick={() => setWatched(anime.id, all(), true)}>All watched</button>
          <button className="select glass" onClick={() => { if (confirming) setWatched(anime.id, all(), false); setConfirming(!confirming) }}>
            {confirming ? 'Tap again to clear all' : 'Clear all'}
          </button>
        </div>
      )}
      {!list.length && <p className="empty">There are {total} episodes so far.</p>}
      <div className={rich ? 'ep-grid rich' : 'ep-grid'}>
        {list.map((n) => {
          const e = info.get(n), done = isWatched(anime.id, n), part = seen[`${anime.id}:${n}`] ?? 0
          return (
            <Holdable key={n} onHold={() => menu(n)} to={`/watch/${anime.id}/${n}`} replace={current !== undefined} className={`holdable ep ${n === current ? 'current' : ''} ${done ? 'done' : ''}`}
              title={e?.title || `Episode ${n}`} aria-label={marking ? `Mark episode ${n} ${done ? 'not watched' : 'watched'}` : undefined}
              onClick={(event) => { if (marking) { event.preventDefault(); setWatched(anime.id, [n], !done) } }}>
              {rich && (
                <div className="thumb">
                  <Img src={e?.thumb ?? anime.bannerImage ?? anime.coverImage.extraLarge} color={anime.coverImage.color} />
                  <i><Play size={18} fill="currentColor" /></i>
                </div>
              )}
              <div className="ep-text">
                <b>{rich ? `Episode ${n}` : n}</b>
                {rich && e?.title && <small>{e.title}</small>}
              </div>
              {done && <Check size={13} className="tick" />}
              {!done && part > 0 && <span className="bar" style={{ width: `${part * 100}%` }} />}
            </Holdable>
          )
        })}
      </div>
    </div>
  )
}
