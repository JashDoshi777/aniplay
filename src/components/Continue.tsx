import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AnimatePresence } from 'motion/react'
import { Check, Info, MoreHorizontal, Play, X } from 'lucide-react'
import { airedCount, fetchDetail } from '../lib/anilist'
import { finishEpisode, removeHistory, type Progress } from '../lib/store'
import { showToast } from '../lib/toast'
import { timeLeft, watchedShare } from '../lib/progress'
import { Img, Rail } from './Cards'
import Confirm from './Confirm'
import Sheet from './Sheet'

export default function Continue({ items }: { items: Progress[] }) {
  const [dropping, setDropping] = useState<Progress | null>(null)
  const [menu, setMenu] = useState<Progress | null>(null)
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()

  const finish = async (p: Progress) => {
    setBusy(true)
    try {
      // The row only knows the episode number; this says whether another one is out.
      const anime = await fetchDetail(p.id)
      finishEpisode(p.id, p.ep < airedCount(anime))
    } catch {
      showToast('Couldn’t check for the next episode. Try again.')
    }
    setBusy(false)
    setMenu(null)
  }

  return (
    <>
      <Rail title="Continue watching">
        {items.map((p) => (
          <div key={p.id} className="resume-item">
            <Link to={watchedShare(p) > 0.9 ? `/anime/${p.id}` : `/watch/${p.id}/${p.ep}`} className="resume glass">
              <Img src={p.cover} color={p.color} />
              <div>
                <strong>{p.title}</strong>
                <small>{['Episode ' + p.ep, timeLeft(p)].filter(Boolean).join(' · ')}</small>
                <span className="progress"><i style={{ width: `${watchedShare(p) * 100}%` }} /></span>
              </div>
              <Play size={16} fill="currentColor" />
            </Link>
            <button className="resume-btn resume-x" onClick={() => setDropping(p)} aria-label={`Remove ${p.title} from Continue watching`}><X size={14} strokeWidth={2.6} /></button>
            <button className="resume-btn resume-more" onClick={() => setMenu(p)} aria-label={`More options for ${p.title}`}><MoreHorizontal size={15} /></button>
          </div>
        ))}
      </Rail>
      <AnimatePresence>
        {dropping && (
          <Confirm title="Remove from Continue watching?" message={`${dropping.title} will leave this row. Episodes you finished stay marked as watched.`}
            action="Remove" onConfirm={() => removeHistory(dropping.id, 'Removed from Continue watching')} onClose={() => setDropping(null)} />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {menu && (
          <Sheet title={menu.title} onClose={() => setMenu(null)}>
            <div className="sheet-rows">
              <button className="sheet-row" disabled={busy} onClick={() => finish(menu)}><Check size={18} /> {busy ? 'Marking…' : `Mark episode ${menu.ep} watched`}</button>
              <button className="sheet-row" onClick={() => navigate(`/anime/${menu.id}`)}><Info size={18} /> Details and episodes</button>
            </div>
          </Sheet>
        )}
      </AnimatePresence>
    </>
  )
}
