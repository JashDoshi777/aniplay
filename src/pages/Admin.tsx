import { useEffect, useState, type ReactNode } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { X } from 'lucide-react'
import { useIsAdmin } from '../lib/admin'
import { cloudEnabled, firebase, signIn, useAccount } from '../lib/cloud'
import { fetchSearch, titleOf, type Media } from '../lib/anilist'
import { setSite, useSite } from '../lib/site'
import { HOME_SECTIONS, parseConfig, type Pick, type SiteConfig } from '../lib/siteConfig'
import { showToast } from '../lib/toast'
import { Segmented } from '../components/Cards'

const Gate = ({ children }: { children: ReactNode }) => <div className="page"><div className="failed glass">{children}</div></div>

export default function Admin() {
  const { user, ready } = useAccount()
  const admin = useIsAdmin()
  const settings = useLocation().pathname.endsWith('/settings')

  if (!cloudEnabled) return <Gate><p>The admin area needs sign-in. Add the four <code>VITE_FIREBASE_*</code> values to this site’s environment and rebuild.</p></Gate>
  if (ready && !user) return <Gate><p>Sign in with your admin account.</p><button className="btn primary" onClick={() => signIn()}>Sign in with Google</button></Gate>
  if (admin === undefined || !user) return <Gate><div className="spinner" /></Gate>
  if (!admin) {
    return (
      <div className="page admin">
        <h1 className="title">Not an admin</h1>
        <p>{user.email} has no admin access. To give it access, in the Firebase console:</p>
        <ol>
          <li>Open Firestore Database, then Rules, paste the contents of <code>firestore.rules</code> and publish.</li>
          <li>Under Data, create a collection called <code>admins</code>.</li>
          <li>Add a document whose ID is <code>{user.uid}</code> (any field will do).</li>
          <li>Reload this page.</li>
        </ol>
      </div>
    )
  }
  return (
    <div className="page admin">
      <h1 className="title">Admin</h1>
      <nav className="admin-tabs">
        <NavLink end to="/admin" className="chip glass">Dashboard</NavLink>
        <NavLink to="/admin/settings" className="chip glass">Settings</NavLink>
      </nav>
      {settings ? <Settings /> : <Dashboard />}
    </div>
  )
}

interface Person { uid: string; name: string; saved: number; started: number; finished: number; seen: number; banned: boolean }
interface Stats { people: Person[]; topSaved: [string, number][]; topWatched: [string, number][] }

const top = (titles: string[]) => {
  const count = new Map<string, number>()
  for (const t of titles) count.set(t, (count.get(t) ?? 0) + 1)
  return [...count].sort((a, b) => b[1] - a[1]).slice(0, 10)
}
const LIMIT = 500

async function readStats(): Promise<Stats> {
  const { db, store } = await firebase
  const [users, banned] = await Promise.all([db.getDocs(db.query(db.collection(store, 'users'), db.limit(LIMIT))), db.getDocs(db.collection(store, 'banned'))])
  const out = new Set(banned.docs.map((d) => d.id))
  const saved: string[] = [], watched: string[] = []
  const people = users.docs.map((d) => {
    const u = d.data()
    const list = (Array.isArray(u.list) ? u.list : []) as { title: string }[]
    const history = Object.values((u.history ?? {}) as Record<string, { title: string; at: number }>)
    // Older records hold this as a map, newer ones as text.
    let progress: Record<string, number> = {}
    try { progress = typeof u.watched === 'string' ? JSON.parse(u.watched) : (u.watched ?? {}) } catch { /* one bad record shouldn't hide the rest */ }
    saved.push(...list.map((x) => x.title))
    watched.push(...history.map((x) => x.title))
    return {
      uid: d.id, name: (u.profile?.name as string) || '', saved: list.length, started: history.length,
      finished: Object.values(progress).filter((v) => v > 0.9).length, seen: Math.max(0, ...history.map((x) => x.at || 0)), banned: out.has(d.id),
    }
  })
  return { people: people.sort((a, b) => b.seen - a.seen), topSaved: top(saved), topWatched: top(watched) }
}

async function health() {
  const check = async (name: string, run: () => Promise<string>) => {
    try { return [name, await run()] as const } catch { return [name, 'Not reachable'] as const }
  }
  return Promise.all([
    check('Video availability check', async () => {
      const r = await fetch('/api/available?mal=52991&ep=1&track=sub', { signal: AbortSignal.timeout(10_000) })
      const { available } = await r.json()
      return available === true ? 'Working' : available === false ? 'Provider has no stream for the test episode' : 'Provider not answering'
    }),
    check('Search index', async () => `${(await (await fetch('/search-index.json')).json()).length ?? 'Loaded'} titles`),
    check('AniList', async () => {
      const r = await fetch('https://graphql.anilist.co', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"query":"{Media(id:1){id}}"}', signal: AbortSignal.timeout(10_000) })
      return r.ok ? 'Working' : r.status === 429 ? 'Rate limited, try again shortly' : `Error ${r.status}`
    }),
  ])
}

function Dashboard() {
  const [stats, setStats] = useState<Stats>()
  const [error, setError] = useState('')
  const [checks, setChecks] = useState<Awaited<ReturnType<typeof health>>>()
  const load = () => { setError(''); readStats().then(setStats, () => setError('Couldn’t read the data. Publish the latest firestore.rules, then retry.')) }
  useEffect(() => { load(); void health().then(setChecks) }, [])

  const ban = async (p: Person) => {
    const { db, store } = await firebase
    const ref = db.doc(store, 'banned', p.uid)
    try {
      await (p.banned ? db.deleteDoc(ref) : db.setDoc(ref, { at: Date.now() }))
      showToast(p.banned ? 'Sync restored for that account' : 'Sync blocked for that account')
      load()
    } catch { showToast('That didn’t save. Try again.') }
  }
  const week = Date.now() - 7 * 86400_000
  const sum = (key: 'saved' | 'finished') => stats?.people.reduce((n, p) => n + p[key], 0) ?? 0
  return (
    <>
      {error && <div className="signin-card"><p>{error}</p><button className="btn primary" onClick={load}>Retry</button></div>}
      <div className="stats">
        {[['Accounts', stats?.people.length], ['Watched in the last 7 days', stats?.people.filter((p) => p.seen > week).length], ['Titles saved', stats && sum('saved')], ['Episodes finished', stats && sum('finished')]].map(([label, value]) => (
          <div key={label as string}><b>{value ?? '…'}</b><span>{label}</span></div>
        ))}
      </div>
      {stats?.people.length === LIMIT && <p>Showing the first {LIMIT} accounts.</p>}
      <div className="settings">
        <section>
          <h2>Health</h2>
          {checks ? checks.map(([name, status]) => <div className="row" key={name}>{name}<small>{status}</small></div>) : <div className="spinner" />}
        </section>
        {([['Most saved', stats?.topSaved], ['Most watched', stats?.topWatched]] as const).map(([title, rows]) => (
          <section key={title}>
            <h2>{title}</h2>
            {rows?.length ? rows.map(([name, n]) => <div className="row" key={name}>{name}<small>{n}</small></div>) : <small>No data yet.</small>}
          </section>
        ))}
      </div>
      <div className="settings"><section>
        <h2>Accounts</h2>
        <div className="scroll">
          <table>
            <thead><tr><th>Account</th><th>Saved</th><th>Started</th><th>Finished</th><th>Last watched</th><th /></tr></thead>
            <tbody>
              {stats?.people.map((p) => (
                <tr key={p.uid}>
                  <td>{p.name || <code>{p.uid.slice(0, 8)}</code>}</td><td>{p.saved}</td><td>{p.started}</td><td>{p.finished}</td>
                  <td>{p.seen ? new Date(p.seen).toLocaleDateString() : '—'}</td>
                  <td><button className="link" onClick={() => void ban(p)}>{p.banned ? 'Unblock sync' : 'Block sync'}</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <small>Blocking stops an account saving to the cloud. They can still watch, and their data stays on their device.</small>
      </section></div>
    </>
  )
}

function TitlePicker({ label, value, max, onChange }: { label: string; value: Pick[]; max: number; onChange: (v: Pick[]) => void }) {
  const [text, setText] = useState('')
  const [found, setFound] = useState<Media[]>([])
  useEffect(() => {
    if (text.trim().length < 2) return setFound([])
    let live = true
    const t = setTimeout(() => fetchSearch(text.trim()).then((m) => live && setFound(m.slice(0, 6)), () => {}), 400)
    return () => { live = false; clearTimeout(t) }
  }, [text])
  return (
    <>
      <label>{label}<input value={text} onChange={(e) => setText(e.target.value)} placeholder="Search a title to add…" /></label>
      {found.filter((m) => !value.some((v) => v.id === m.id)).map((m) => (
        <button key={m.id} className="row" disabled={value.length >= max} onClick={() => { onChange([...value, { id: m.id, title: titleOf(m) }]); setText('') }}>
          {titleOf(m)} <small>{m.seasonYear}</small>
        </button>
      ))}
      <div className="picks">
        {value.map((v) => <button key={v.id} className="chip glass" onClick={() => onChange(value.filter((x) => x.id !== v.id))} aria-label={`Remove ${v.title}`}>{v.title} <X size={13} /></button>)}
      </div>
    </>
  )
}

function Settings() {
  const live = useSite()
  const [draft, setDraft] = useState<SiteConfig>(live)
  const [saving, setSaving] = useState(false)
  const changed = JSON.stringify(draft) !== JSON.stringify(live)
  const set = (change: Partial<SiteConfig>) => setDraft((d) => ({ ...d, ...change }))
  const toggle = (label: string, on: boolean, change: () => void) => (
    <button key={label} className="row" role="switch" aria-checked={on} onClick={change}>{label} <i className={on ? 'switch on' : 'switch'} /></button>
  )
  const save = async () => {
    setSaving(true)
    const next = parseConfig(draft)
    try {
      const { db, store } = await firebase
      await db.setDoc(db.doc(store, 'config', 'site'), { json: JSON.stringify(next), updatedAt: Date.now() })
      setSite(next)
      setDraft(next)
      showToast('Saved. Visitors get it within five minutes.')
    } catch { showToast('Not saved. Publish the latest firestore.rules and try again.') }
    setSaving(false)
  }
  const { announcement: a, maintenance: m, features: f } = draft
  return (
    <>
      <div className="settings">
        <section>
          <h2>Announcement</h2>
          {toggle('Show a banner', a.on, () => set({ announcement: { ...a, on: !a.on } }))}
          <label>Message<input value={a.text} maxLength={240} onChange={(e) => set({ announcement: { ...a, text: e.target.value } })} /></label>
          <label>Link (optional)<input value={a.link} placeholder="https://… or /browse" onChange={(e) => set({ announcement: { ...a, link: e.target.value } })} /></label>
        </section>
        <section>
          <h2>Maintenance</h2>
          {toggle('Close the site to visitors', m.on, () => set({ maintenance: { ...m, on: !m.on } }))}
          <label>Message<textarea rows={3} maxLength={400} value={m.message} onChange={(e) => set({ maintenance: { ...m, message: e.target.value } })} /></label>
          <small>The admin pages stay open.</small>
        </section>
        <section>
          <h2>Features</h2>
          {([['signIn', 'Google sign-in'], ['schedule', 'Schedule page'], ['trailers', 'Trailers'], ['import', 'Import from AniList'], ['adult', 'Adult (18+) titles']] as const)
            .map(([key, label]) => toggle(label, f[key], () => set({ features: { ...f, [key]: !f[key] } })))}
        </section>
        <section>
          <h2>Player</h2>
          <div className="row">No-ad player
            <Segmented id="admin-noad" value={draft.noAd} onChange={(noAd) => set({ noAd })} options={[{ value: 'choice', label: 'Viewer chooses' }, { value: 'on', label: 'Always on' }, { value: 'off', label: 'Off' }]} />
          </div>
        </section>
        <section>
          <h2>Home page sections</h2>
          {HOME_SECTIONS.map(([key, label]) => toggle(label, !draft.hiddenSections.includes(key), () =>
            set({ hiddenSections: draft.hiddenSections.includes(key) ? draft.hiddenSections.filter((x) => x !== key) : [...draft.hiddenSections, key] })))}
        </section>
        <section>
          <h2>Titles</h2>
          <TitlePicker label="Pinned to the home banner (up to 6)" value={draft.featured} max={6} onChange={(featured) => set({ featured })} />
          <TitlePicker label="Hidden from the whole site" value={draft.blocked} max={500} onChange={(blocked) => set({ blocked })} />
          <small>A title you already hid won’t appear in search here. Remove it from the list to bring it back.</small>
        </section>
      </div>
      <div className="save">
        <Link className="link" to="/">View site</Link>
        <button className="btn primary" disabled={!changed || saving} onClick={() => void save()}>{saving ? 'Saving…' : changed ? 'Save changes' : 'Saved'}</button>
      </div>
    </>
  )
}
