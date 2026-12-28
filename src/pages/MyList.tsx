import { useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { X } from 'lucide-react'
import { history, myList, removeHistory, setStatus, STATUSES, toggleList, type Saved, type Status } from '../lib/store'
import { useNewEpisodes } from '../lib/library'
import { Img, Segmented } from '../components/Cards'
import ImportList from '../components/ImportList'
import { useSite } from '../lib/site'
import { timeLeft, watchedShare } from '../lib/progress'

function Tile({ item, to, sub, share, badge, onRemove, children }: { item: Saved; to: string; sub?: string; share?: number; badge?: string; onRemove: () => void; children?: ReactNode }) {
  return (
    <motion.div layout className="card" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }}>
      <Link to={to}>
        <motion.div className="poster" whileHover={{ y: -8, scale: 1.03 }}>
          <Img src={item.cover} color={item.color} alt={item.title} />
          {badge && <span className="badge glass-dark">{badge}</span>}
        </motion.div>
      </Link>
      <button className="remove glass-dark" onClick={onRemove} aria-label={`Remove ${item.title}`}><X size={15} /></button>
      <h3>{item.title}</h3>
      {sub && <p>{sub}</p>}
      {!!share && <span className="progress"><i style={{ width: `${share * 100}%` }} /></span>}
      {children}
    </motion.div>
  )
}

const TABS: { value: Status | 'all'; label: string }[] = [
  { value: 'all', label: 'All' }, { value: 'watching', label: 'Watching' }, { value: 'planning', label: 'Planned' },
  { value: 'completed', label: 'Done' }, { value: 'dropped', label: 'Dropped' },
]

export default function MyList() {
  const list = myList.use()
  const { features } = useSite()
  const hist = history.use()
  const fresh = new Map(useNewEpisodes().map((x) => [x.media.id, x.episode]))
  const [params, setParams] = useSearchParams()
  const view = params.get('view') === 'history' ? 'history' : 'saved'
  const [filter, setFilter] = useState<Status | 'all'>('all')
  const inTab = (t: Status | 'all') => (t === 'all' ? list : list.filter((x) => (x.status ?? 'planning') === t))
  const shown = inTab(filter)
  const recent = Object.values(hist).sort((a, b) => b.at - a.at)
  const where = (id: number) => {
    const p = hist[id]
    return p ? { sub: [`Episode ${p.ep}`, timeLeft(p)].filter(Boolean).join(' · '), share: watchedShare(p) } : {}
  }
  return (
    <div className="page">
      <div className="list-head">
        <h1 className="title">My List</h1>
        {view === 'saved' && features.import && <ImportList />}
      </div>
      <div className="list-tools">
        <Segmented id="list-view" value={view} onChange={(v) => setParams(v === 'history' ? { view: v } : {}, { replace: true })}
          options={[{ value: 'saved', label: 'Saved' }, { value: 'history', label: 'History' }]} />
        {view === 'saved' && (
          <div className="list-tabs">
            {TABS.map((t) => (
              <button key={t.value} className={t.value === filter ? 'on' : ''} aria-pressed={t.value === filter} onClick={() => setFilter(t.value)}>
                <strong>{inTab(t.value).length}</strong><span>{t.label}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      {view === 'saved' ? (
        <>
          {!list.length && <p className="empty">Nothing saved yet. Tap “My List” on any anime. <Link className="link" to="/browse">Browse anime</Link></p>}
          {list.length > 0 && !shown.length && <p className="empty">Nothing here yet.</p>}
          <div className="grid library">
            <AnimatePresence>
              {shown.map((x) => (
                <Tile key={x.id} item={x} to={`/anime/${x.id}`} {...where(x.id)} badge={fresh.has(x.id) ? `New EP ${fresh.get(x.id)}` : undefined} onRemove={() => toggleList(x)}>
                  <select className="select glass status" value={x.status ?? 'planning'} onChange={(e) => setStatus(x.id, e.target.value as Status)} aria-label={`Status of ${x.title}`}>
                    {STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                  </select>
                </Tile>
              ))}
            </AnimatePresence>
          </div>
        </>
      ) : (
        <>
          {!recent.length && <p className="empty">Nothing watched yet.</p>}
          <div className="grid library">
            <AnimatePresence>
              {recent.map((p) => (
                <Tile key={p.id} item={p} to={`/watch/${p.id}/${p.ep}`} {...where(p.id)} onRemove={() => removeHistory(p.id)} />
              ))}
            </AnimatePresence>
          </div>
        </>
      )}
    </div>
  )
}
