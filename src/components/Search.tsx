import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'motion/react'
import { Check, Clock, Plus, Search as Icon, Star, X } from 'lucide-react'
import { myList, toggleList } from '../lib/store'
import { fetchSearch, formatName, titleOf, type Media } from '../lib/anilist'
import { useSite } from '../lib/site'
import { allowed } from '../lib/siteConfig'
import { useCloseRequest } from '../lib/back'
import { loadIndex, loadedIndex, normalize, search, type Entry } from '../lib/search'
import { Img } from './Cards'

const RECENT = 'aniplay:recent-searches'
const readRecent = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT) ?? '[]')
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []
  } catch {
    return []
  }
}
const writeRecent = (v: string[]) => { try { localStorage.setItem(RECENT, JSON.stringify(v)) } catch { /* private mode */ } }

const fromMedia = (m: Media): Entry => ({
  id: m.id, title: titleOf(m), format: m.format ?? '', year: m.seasonYear ?? m.startDate.year ?? 0, episodes: m.episodes ?? 0,
  score: m.averageScore ?? 0, genres: m.genres.slice(0, 3), cover: m.coverImage.large, color: m.coverImage.color, isAdult: m.isAdult,
})

/** Bolds the parts of a title that match what was typed. */
function highlight(title: string, query: string): ReactNode {
  const words = query.trim().split(/\s+/).filter(Boolean).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  if (!words.length) return title
  return title.split(new RegExp(`(${words.join('|')})`, 'gi')).map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part))
}

export default function Search({ onClose }: { onClose: () => void }) {
  const [text, setText] = useState('')
  const [active, setActive] = useState(0)
  const [index, setIndex] = useState(loadedIndex)
  const [remote, setRemote] = useState<{ term: string; media: Entry[]; error?: string }>({ term: '', media: [] })
  const [recent, setRecent] = useState(readRecent)
  const navigate = useNavigate()
  const list = useRef<HTMLDivElement>(null)

  const term = text.trim()
  const typed = normalize(term)

  useEffect(() => { loadIndex().then(setIndex, () => {}) }, [])

  // Local matches update on every keystroke; AniList fills in everything else shortly after.
  const config = useSite()
  const saved = new Set(myList.use().map((x) => x.id))
  const local = useMemo(() => (index ? search(index.filter((e) => allowed(config, e.id, e.isAdult)), term) : []), [index, term, config])

  useEffect(() => {
    if (typed.length < 2) return
    let live = true
    const t = setTimeout(() => {
      fetchSearch(term).then(
        (media) => live && setRemote({ term, media: media.map(fromMedia) }),
        (e: Error) => live && setRemote({ term, media: [], error: e.message }),
      )
    }, 350) // one request per pause in typing keeps us inside AniList's limit
    return () => { live = false; clearTimeout(t) }
  }, [term])

  const waiting = typed.length >= 2 && remote.term !== term
  const results = useMemo(() => {
    if (!typed) return index?.filter((e) => allowed(config, e.id, e.isAdult)).slice(0, 18) ?? []
    const extra = remote.term === term ? remote.media.filter((m) => !local.some((l) => l.id === m.id)) : []
    const all = [...local, ...extra]
    const exact = all.filter((m) => normalize(m.title) === typed)
    return [...exact, ...all.filter((m) => !exact.includes(m))]
  }, [index, typed, term, local, remote, config])

  useEffect(() => { setActive(0); if (list.current) list.current.scrollTop = 0 }, [term])
  // Braces matter: Chrome's scrollIntoView can return a Promise, which React would treat as a cleanup.
  useEffect(() => { list.current?.querySelector('.active')?.scrollIntoView({ block: 'nearest' }) }, [active])

  useCloseRequest(onClose)
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = ''; before?.focus?.() }
  }, [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [onClose])

  const remember = () => {
    if (typed.length < 2) return
    const next = [term, ...recent.filter((r) => normalize(r) !== typed)].slice(0, 6)
    setRecent(next)
    writeRecent(next)
  }
  const open = (id: number) => { remember(); onClose(); navigate(`/anime/${id}`) }
  const seeAll = () => { remember(); onClose(); navigate(`/browse?q=${encodeURIComponent(term)}`) }

  const onKey = (e: React.KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return // Japanese/Chinese input: Enter only confirms the characters
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.max(Math.min(a + 1, results.length - 1), 0)) }
    if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)) }
    if (e.key === 'Enter') {
      e.preventDefault()
      if (results[active]) open(results[active].id)
      else if (typed) seeAll()
    }
  }

  const loading = typed ? !results.length && (waiting || !index) : !index
  return (
    <motion.div className="scrim search-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }} onMouseDown={onClose}>
      <motion.div className="spotlight glass" role="dialog" aria-modal="true" aria-label="Search" onMouseDown={(e) => e.stopPropagation()}
        initial={{ y: -30, scale: 0.95 }} animate={{ y: 0, scale: 1 }} exit={{ y: -20, scale: 0.96 }}>
        <div className="spot-input">
          <Icon size={22} />
          <input autoFocus value={text} onChange={(e) => setText(e.target.value)} onKeyDown={onKey} placeholder="Search by title…"
            type="search" enterKeyHint="search" autoComplete="off" autoCorrect="off" spellCheck={false} maxLength={100}
            role="combobox" aria-expanded="true" aria-controls="search-results" aria-autocomplete="list"
            aria-activedescendant={results[active] ? `result-${results[active].id}` : undefined} />
          {waiting && <span className="spinner small" aria-label="Searching" />}
          <button className="icon-btn" onClick={onClose} aria-label="Close search"><X size={18} /></button>
        </div>
        {!typed && recent.length > 0 && (
          <div className="spot-recent">
            <Clock size={14} aria-hidden />
            {recent.map((r) => <button key={r} className="chip glass" onClick={() => setText(r)}>{r}</button>)}
            <button className="link" onClick={() => { setRecent([]); writeRecent([]) }}>Clear</button>
          </div>
        )}
        <div className="spot-label" aria-live="polite">
          {typed ? `Results for “${term}”` : 'Popular'}
          {typed.length >= 2 && <button className="link" onClick={seeAll}>See all</button>}
        </div>
        <div className="spot-results" ref={list} id="search-results" role="listbox">
          {loading && Array.from({ length: 6 }, (_, i) => <div key={i} className="spot-row skeleton" />)}
          {!loading && !results.length && !!typed && (
            <p className="empty">{remote.error && remote.term === term ? remote.error : `No anime matches “${term}”. Try the Japanese title.`}</p>
          )}
          {!index && !typed && !loading && <p className="empty">Start typing to search.</p>}
          {results.map((m, i) => (
            <div key={m.id} className="spot-item">
            <button id={`result-${m.id}`} role="option" aria-selected={i === active} tabIndex={-1}
              className={i === active ? 'spot-row active' : 'spot-row'} onMouseMove={() => setActive(i)} onClick={() => open(m.id)}>
              <Img src={m.cover} color={m.color} />
              <span>
                <strong>{highlight(m.title, term)}</strong>
                <small>{[formatName(m.format), m.year || null, m.episodes ? `${m.episodes} ep` : null].filter(Boolean).join(' · ')}</small>
                <em>{m.isAdult ? '18+ · Adult' : m.genres.join(', ')}</em>
              </span>
              {m.score > 0 && <b className="score"><Star size={12} fill="currentColor" />{(m.score / 10).toFixed(1)}</b>}
            </button>
            <button className="icon-btn spot-add" onMouseDown={(e) => e.preventDefault()} onClick={() => toggleList({ id: m.id, title: m.title, cover: m.cover, color: m.color })}
              aria-label={saved.has(m.id) ? `Remove ${m.title} from My List` : `Add ${m.title} to My List`} aria-pressed={saved.has(m.id)}>
              {saved.has(m.id) ? <Check size={17} /> : <Plus size={17} />}
            </button>
            </div>
          ))}
        </div>
      </motion.div>
    </motion.div>
  )
}
