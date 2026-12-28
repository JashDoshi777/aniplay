import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { X } from 'lucide-react'
import { history, myList, removeHistory, setStatus, STATUSES, toggleList, type Saved, type Status } from '../lib/store'
import { useNewEpisodes } from '../lib/library'
import { Img, Segmented } from '../components/Cards'
import ImportList from '../components/ImportList'
import { useSite } from '../lib/site'

function Tile({ item, to, sub, badge, onRemove, children }: { item: Saved; to: string; sub?: string; badge?: string; onRemove: () => void; children?: ReactNode }) {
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
      {children}
    </motion.div>
  )
}

export default function MyList() {
  const list = myList.use()
  const { features } = useSite()
  const hist = history.use()
  const fresh = new Map(useNewEpisodes().map((x) => [x.media.id, x.episode]))
  const [filter, setFilter] = useState<Status | 'all'>('all')
  const shown = filter === 'all' ? list : list.filter((x) => (x.status ?? 'planning') === filter)
  const recent = Object.values(hist).sort((a, b) => b.at - a.at)
  return (
    <div className="page">
      <h1 className="title">My List</h1>
      <div className="list-tools">
        <Segmented id="list-filter" value={filter} onChange={setFilter} options={[{ value: 'all', label: 'All' }, ...STATUSES]} />
        {features.import && <ImportList />}
      </div>
      {!list.length && <p className="empty">Nothing saved yet. Tap “My List” on any anime. <Link className="link" to="/browse">Browse anime</Link></p>}
      {list.length > 0 && !shown.length && <p className="empty">Nothing here yet.</p>}
      <div className="grid library">
        <AnimatePresence>
          {shown.map((x) => (
            <Tile key={x.id} item={x} to={`/anime/${x.id}`} badge={fresh.has(x.id) ? `New EP ${fresh.get(x.id)}` : undefined} onRemove={() => toggleList(x)}>
              <select className="select glass status" value={x.status ?? 'planning'} onChange={(e) => setStatus(x.id, e.target.value as Status)} aria-label={`Status of ${x.title}`}>
                {STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </Tile>
          ))}
        </AnimatePresence>
      </div>
      {recent.length > 0 && <h1 className="title">History</h1>}
      <div className="grid library">
        <AnimatePresence>
          {recent.map((p) => (
            <Tile key={p.id} item={p} to={`/watch/${p.id}/${p.ep}`} sub={`Episode ${p.ep}`}
              onRemove={() => removeHistory(p.id)} />
          ))}
        </AnimatePresence>
      </div>
    </div>
  )
}
