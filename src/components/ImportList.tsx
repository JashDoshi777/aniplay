import { useState } from 'react'
import { Download } from 'lucide-react'
import { fetchAniListList } from '../lib/anilist'
import { importEntries } from '../lib/importList'

export default function ImportList() {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  const run = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim() || busy) return
    setBusy(true)
    setMessage('')
    try {
      const r = importEntries(await fetchAniListList(name.trim()))
      setMessage(`Added ${r.added} shows and marked ${r.episodes} episodes watched.${r.skipped ? ` Left out ${r.skipped} adult titles.` : ''}`)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Import failed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="import">
      <button className="btn glass" onClick={() => setOpen(!open)} aria-expanded={open} aria-label="Import from AniList"><Download size={16} /> Import</button>
      {open && (
        <form onSubmit={run}>
          <input className="select glass" value={name} onChange={(e) => setName(e.target.value)} placeholder="AniList username" aria-label="AniList username"
            autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={40} autoFocus />
          <button className="btn primary" disabled={busy || !name.trim()}>{busy ? 'Importing…' : 'Import'}</button>
        </form>
      )}
      {message && <p role="status">{message}</p>}
    </div>
  )
}
