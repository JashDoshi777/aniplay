import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { X } from 'lucide-react'
import { useSite } from '../lib/site'

/** The admin's announcement. Dismissing it hides that message only. */
export default function Notices() {
  const { announcement: a } = useSite()
  const { pathname } = useLocation()
  const [dismissed, setDismissed] = useState(() => localStorage.getItem('aniplay:dismissed'))
  if (!a.on || !a.text || dismissed === a.text || pathname.startsWith('/admin')) return null
  return (
    <div className="announce" role="status">
      <span>{a.text} {a.link && (a.link.startsWith('/') ? <Link to={a.link}>Open</Link> : <a href={a.link} target="_blank" rel="noreferrer">Open</a>)}</span>
      <button onClick={() => { localStorage.setItem('aniplay:dismissed', a.text); setDismissed(a.text) }} aria-label="Dismiss announcement"><X size={16} /></button>
    </div>
  )
}
