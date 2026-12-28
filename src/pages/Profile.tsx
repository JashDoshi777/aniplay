import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { Camera, Check, ChevronDown, Image as ImageIcon, LogOut, Search, Download, Smartphone } from 'lucide-react'
import { download } from '../lib/download'
import { install, needsIosHint, useCanInstall } from '../lib/install'
import { fetchBrowse, fetchCharacters, titleOf, useAsync } from '../lib/anilist'
import { history, marks, myList, prefs, profile, saveProfile, theme, watched } from '../lib/store'
import { useSite } from '../lib/site'
import { useIsAdmin } from '../lib/admin'
import Sheet from '../components/Sheet'
import { cloudEnabled, signIn, signOut, useAccount } from '../lib/cloud'
import { Failed, Img, Segmented } from '../components/Cards'
import { GENRES } from './Home'

function AvatarPicker({ current, onPick }: { current: string; onPick: (url: string) => void }) {
  const [text, setText] = useState('')
  const [term, setTerm] = useState('')
  useEffect(() => {
    const t = setTimeout(() => setTerm(text.trim()), 450)
    return () => clearTimeout(t)
  }, [text])
  const { data, error, reload } = useAsync(() => fetchCharacters(term.length >= 2 ? term : ''), [term])
  return (
    <>
      <div className="spot-input"><Search size={20} /><input value={text} onChange={(e) => setText(e.target.value)} placeholder="Search a character…" /></div>
      <div className="avatar-grid">
        {error && <Failed message={error} retry={reload} />}
        {!data && !error && Array.from({ length: 18 }, (_, i) => <span key={i} className="avatar-choice skeleton" />)}
        {data?.map((c) => (
          <motion.button key={c.id} className={c.image.large === current ? 'avatar-choice on' : 'avatar-choice'} whileHover={{ scale: 1.08 }} whileTap={{ scale: 0.94 }} onClick={() => onPick(c.image.large)} title={c.name.full}>
            <Img src={c.image.large} alt={c.name.full} />
            {c.image.large === current && <i><Check size={14} /></i>}
            <small>{c.name.full}</small>
          </motion.button>
        ))}
        {data && !data.length && <p className="empty">No character matches “{term}”.</p>}
      </div>
    </>
  )
}

function CoverDropdown({ current, onPick }: { current: string; onPick: (url: string) => void }) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [term, setTerm] = useState('')
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const t = setTimeout(() => setTerm(text.trim()), 400)
    return () => clearTimeout(t)
  }, [text])
  useEffect(() => {
    if (!open) return
    const outside = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false)
    const escape = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    addEventListener('pointerdown', outside)
    addEventListener('keydown', escape)
    return () => { removeEventListener('pointerdown', outside); removeEventListener('keydown', escape) }
  }, [open])
  const searching = term.length >= 2
  const { data, error, reload } = useAsync(
    () => (open ? fetchBrowse(searching ? { search: term, sort: 'SEARCH_MATCH' } : { sort: 'TRENDING_DESC' }, 1, 20) : Promise.resolve(undefined)),
    [open, term],
  )
  const pick = (url: string) => { onPick(url); setOpen(false) }

  return (
    <div ref={box}>
      <div className="cover" style={current ? { backgroundImage: `url(${current})` } : undefined}>
      <button className="btn glass-dark" onClick={() => setOpen(!open)} aria-expanded={open}>
        <ImageIcon size={16} /> {current ? 'Change cover' : 'Add cover'} <ChevronDown size={15} className={open ? 'flip' : ''} />
      </button>
      </div>
      <AnimatePresence>
        {open && (
          <motion.div className="cover-drop" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
            <div className="spot-input"><Search size={18} /><input autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder="Search any anime…" /></div>
            <div className="cover-list">
              {current && <button className="link" onClick={() => pick('')}>Remove cover</button>}
              <div className="spot-label">{searching ? `Results for “${term}”` : 'Trending'}</div>
              {error && <Failed message={error} retry={reload} />}
              {!data && !error && Array.from({ length: 4 }, (_, i) => <div key={i} className="cover-row skeleton" />)}
              {data && !data.media.length && <p className="empty">No anime matches “{term}”.</p>}
              {data?.media.map((m) => (
                <div key={m.id} className="cover-row">
                  <small>{titleOf(m)}</small>
                  <div>
                    {m.bannerImage && (
                      <button className={current === m.bannerImage ? 'wide on' : 'wide'} onClick={() => pick(m.bannerImage!)} aria-label={`${titleOf(m)} banner`}><Img src={m.bannerImage} color={m.coverImage.color} /></button>
                    )}
                    <button className={current === m.coverImage.extraLarge ? 'tall on' : 'tall'} onClick={() => pick(m.coverImage.extraLarge)} aria-label={`${titleOf(m)} poster`}><Img src={m.coverImage.large} color={m.coverImage.color} /></button>
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export default function Profile() {
  const { user } = useAccount()
  const me = profile.use()
  const settings = prefs.use()
  const list = myList.use()
  const hist = history.use()
  const seen = watched.use()
  const marked = marks.use()
  const [picking, setPicking] = useState(false)
  const mode = theme.use()
  const { features } = useSite()
  const isAdmin = useIsAdmin()
  const canInstall = useCanInstall()
  const exportData = () => download(`aniplay-${new Date().toISOString().slice(0, 10)}.json`, 'application/json',
    JSON.stringify({ exportedAt: new Date().toISOString(), list, history: hist, watched: seen, marks: marked }, null, 2))

  const name = me.name || user?.name || 'You'
  const avatar = me.avatar || user?.photo
  const stats = [
    { label: 'Episodes finished', value: new Set([...Object.keys(seen).filter((k) => seen[k] > 0.9), ...Object.keys(marked).filter((k) => marked[k] > 0)]).size },
    { label: 'Shows started', value: Object.keys(hist).length },
    { label: 'In My List', value: list.length },
  ]
  const toggleGenre = (g: string) => saveProfile({ genres: me.genres.includes(g) ? me.genres.filter((x) => x !== g) : [...me.genres, g] })

  return (
    <div className="page profile">
      {user ? (
        <>
          <CoverDropdown current={me.banner} onPick={(banner) => saveProfile({ banner })} />
          <div className="who">
            <motion.button className="avatar-main" whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.96 }} onClick={() => setPicking(true)} aria-label="Change profile picture">
              {avatar ? <img src={avatar} alt="" referrerPolicy="no-referrer" /> : <span>{name[0]}</span>}
              <i><Camera size={16} /></i>
            </motion.button>
            <div><h1>{name}</h1><p>{user.email}</p></div>
          </div>
        </>
      ) : (
        <>
          <h1 className="title">You</h1>
          <div className="signin-card">
            <p>Your list and history are saved in this browser.{cloudEnabled && features.signIn ? ' Sign in to keep them on all your devices.' : ''}</p>
            {cloudEnabled && features.signIn && <button className="btn primary" onClick={() => signIn()}>Sign in with Google</button>}
          </div>
        </>
      )}

      <div className="stats">{stats.map((s) => <div key={s.label}><b>{s.value}</b><span>{s.label}</span></div>)}</div>

      <div className="settings">
        {user && (
          <section>
            <h2>About you</h2>
            <label>Display name
              <input key={me.name} defaultValue={me.name} placeholder={user.name} maxLength={30} onBlur={(e) => e.target.value.trim() !== me.name && saveProfile({ name: e.target.value.trim() })}
                onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
            </label>
            <label>Bio
              <textarea key={me.bio} defaultValue={me.bio} placeholder="Say something about your taste in anime" maxLength={160} rows={3} onBlur={(e) => e.target.value.trim() !== me.bio && saveProfile({ bio: e.target.value.trim() })} />
            </label>
            {(me.avatar || me.banner) && <button className="link" onClick={() => saveProfile({ avatar: '', banner: '' })}>Use my Google photo and no cover</button>}
          </section>
        )}

        <section>
          <h2>Playback</h2>
          <div className="row">Preferred audio
            <Segmented id="pref-track" value={settings.track} onChange={(track) => prefs.set({ ...settings, track })} options={[{ value: 'sub', label: 'Sub' }, { value: 'hsub', label: 'Hard sub' }, { value: 'dub', label: 'Dub' }]} />
          </div>
          {([['autoNext', 'Play next episode automatically'], ['autoSkip', 'Skip intros and outros automatically']] as const).map(([key, label]) => (
            <button key={key} className="row" role="switch" aria-checked={settings[key]} onClick={() => prefs.set({ ...settings, [key]: !settings[key] })}>
              {label} <i className={settings[key] ? 'switch on' : 'switch'} />
            </button>
          ))}
          <div className="row">Appearance
            <Segmented id="pref-theme" value={mode} onChange={(t) => theme.set(t)} options={[{ value: 'dark', label: 'Dark' }, { value: 'light', label: 'Light' }]} />
          </div>
          <small>Playback settings are saved on this device.</small>
        </section>

        <section>
          <h2>Favourite genres</h2>
          <div className="chips flush wrap">{GENRES.map((g) => <button key={g} className={me.genres.includes(g) ? 'chip glass on' : 'chip glass'} onClick={() => toggleGenre(g)}>{g}</button>)}</div>
          {me.genres.length > 0 && <div className="genre-links">{me.genres.map((g) => <Link key={g} className="link" to={`/browse?genre=${encodeURIComponent(g)}`}>Browse {g}</Link>)}</div>}
        </section>
      </div>

      <div className="settings">
        <section>
          <h2>App and data</h2>
          {canInstall && <button className="btn glass" onClick={() => install()}><Smartphone size={16} /> Install Aniplay</button>}
          {needsIosHint() && <p className="note">To install on iPhone or iPad, open this page in Safari, tap Share, then “Add to Home Screen”.</p>}
          <button className="btn glass" disabled={!list.length && !Object.keys(hist).length} onClick={exportData}><Download size={16} /> Export my list and history</button>
          <small>A file with your list, progress and watched episodes.</small>
        </section>
      </div>

      <div className="center">
        {isAdmin && <Link className="btn glass" to="/admin">Admin</Link>}
        {user && <button className="btn glass" onClick={() => signOut()}><LogOut size={16} /> Sign out</button>}
      </div>

      <AnimatePresence>
        {picking && (
          <Sheet title="Choose your character" onClose={() => setPicking(false)}>
            <AvatarPicker current={me.avatar} onPick={(avatar) => { saveProfile({ avatar }); setPicking(false) }} />
          </Sheet>
        )}
      </AnimatePresence>
    </div>
  )
}
