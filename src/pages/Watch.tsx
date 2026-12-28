import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronLeft, SkipBack, SlidersHorizontal, SkipForward } from 'lucide-react'
import { airedCount, episodeInfo, fetchDetail, titleOf, useAsync } from '../lib/anilist'
import { history, myList, prefs, saveProgress, setStatus } from '../lib/store'
import { Failed, Segmented } from '../components/Cards'
import Shield from '../components/Shield'
import Sheet from '../components/Sheet'
import { useSite } from '../lib/site'
import Episodes from '../components/Episodes'
import { NextEpisode } from '../components/Countdown'
import { saveable } from './Home'
import { Seasons } from './Anime'
import AgeGate from '../components/AgeGate'

const ORIGIN = 'https://zokoanime.video'
type Track = 'sub' | 'hsub' | 'dub'

async function check(mal: number, ep: number, track: Track): Promise<boolean | null> {
  try {
    const r = await fetch(`/api/available?mal=${mal}&ep=${ep}&track=${track}`, { signal: AbortSignal.timeout(10_000) })
    return (await r.json()).available ?? null
  } catch {
    return null
  }
}

export default function Watch() {
  const params = useParams()
  const id = Number(params.id), ep = Number(params.ep)
  const validEp = Number.isInteger(ep) && ep >= 1 && ep <= 99999
  const navigate = useNavigate()
  const { data: m, error, reload } = useAsync(() => fetchDetail(id), [id])
  const [consent, setConsent] = useState(false)
  const settings = prefs.use()
  const { noAd } = useSite()
  const shield = noAd === 'choice' ? settings.shield : noAd === 'on'
  const [options, setOptions] = useState(false)
  const wrap = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLIFrameElement>(null)
  const [reloads, setReloads] = useState(0)
  const [countdown, setCountdown] = useState<number | null>(null)

  const mal = m && validEp && (!m.isAdult || consent) ? m.idMal : null
  const { data: tracks } = useAsync(async () => {
    if (!mal) return undefined
    const [sub, hsub, dub] = await Promise.all((['sub', 'hsub', 'dub'] as const).map((t) => check(mal, ep, t)))
    return { sub, hsub, dub }
  }, [mal, ep])

  // Use the preferred track if it exists for this episode, otherwise the first that does.
  const track: Track | undefined = tracks && (tracks[settings.track] !== false ? settings.track : (['sub', 'hsub', 'dub'] as const).find((t) => tracks[t] !== false))

  const send = (msg: object) => frame.current?.contentWindow?.postMessage({ channel: 'zokoanime', ...msg }, ORIGIN)
  const total = m ? airedCount(m) : 0
  const go = (n: number) => navigate(`/watch/${id}/${n}`, { replace: true })

  useEffect(() => { setCountdown(null); setReloads(0) }, [id, ep])
  // N and P change episode. (While the video itself has focus, keys go to the player.)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName)) return
      if (document.querySelector('[aria-modal="true"]') || !validEp) return
      if (e.key.toLowerCase() === 'n' && ep < total) go(ep + 1)
      if (e.key.toLowerCase() === 'p' && ep > 1) go(ep - 1)
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [id, ep, total])
  useEffect(() => {
    if (countdown === null) return
    if (countdown === 0) return void go(ep + 1)
    const t = setTimeout(() => setCountdown(countdown - 1), 1000)
    return () => clearTimeout(t)
  }, [countdown])

  // Nothing is recorded for locked titles or episodes that don't exist.
  const playable = !!m && (!m.isAdult || consent) && validEp && (airedCount(m) === 0 ? m.status === 'RELEASING' : ep <= airedCount(m))

  // Fixed for as long as this video is on screen: a changing address would reload it.
  const src = useMemo(() => {
    const p = prefs.get()
    return `${ORIGIN}/stream/mal/${mal}/${ep}/${track}?color=e5e5ea&autonext=${p.autoNext ? 1 : 0}&autoskip=${p.autoSkip ? 1 : 0}`
  }, [mal, ep, track])

  useEffect(() => {
    if (!m) return
    document.title = `${titleOf(m)} · Episode ${ep} · Aniplay`
    return () => void (document.title = 'Aniplay')
  }, [m, ep])

  useEffect(() => {
    if (!m || !playable) return
    // Nothing is written until the video really plays: merely opening a page must not
    // replace your place in another episode, or a newer position from another device.
    let lastSave = 0, started = false, ended = false
    // Where this episode was left, possibly on another device. The player also keeps its own
    // (per browser) position and may apply it after ours, so check that ours took.
    let target = 0, tries = 0, lastTry = 0, heldSince = 0
    const savedPosition = () => {
      const entry = history.get()[m.id]
      return entry?.ep === ep && entry.position > 10 && entry.position < entry.duration * 0.95 ? entry.position : 0
    }
    const resumeAt = (time: number) => {
      target = time
      tries = 0
      heldSince = 0
      if (target) send({ type: 'seek', time: target })
    }
    let asked = 0
    // Leaving a different episode half-watched? Then a peek at this one shouldn't replace it.
    const before = history.get()[m.id]
    const minimum = before && before.ep !== ep && before.position > 10 && before.position < before.duration * 0.9 ? 30 : 5
    const tellFullscreen = () => send({ type: 'fullscreen', active: document.fullscreenElement === wrap.current })
    const onMessage = (e: MessageEvent) => {
      // Only trust the current player frame; a previous episode's frame may still be reporting.
      if (e.origin !== ORIGIN || e.source !== frame.current?.contentWindow) return
      const msg = e.data
      if (msg?.channel !== 'zokoanime') return
      if (msg.type === 'ready') {
        tellFullscreen()
        send({ type: 'autoskip', on: prefs.get().autoSkip })
        send({ type: 'autonext', on: prefs.get().autoNext })
        asked = savedPosition()
        resumeAt(asked)
      }
      if (msg.type === 'play' && !started) {
        started = true
        // Sync may have delivered a newer position since the player became ready.
        const latest = savedPosition()
        if (latest && Math.abs(latest - asked) > 15) resumeAt(latest)
      }
      if (msg.type === 'skipped') target = 0
      if (msg.type === 'watching-log' && msg.duration > 0) {
        const now = Date.now()
        if (target) {
          if (Math.abs(msg.currentTime - target) < 15) {
            // It must stay there: the player's own resume can land a moment after ours.
            heldSince ||= now
            if (now - heldSince > 2000) target = 0
          } else {
            heldSince = 0
            if (tries >= 3) target = 0
            else if (now - lastTry > 1000) {
              lastTry = now
              tries++
              send({ type: 'seek', time: target })
            }
          }
        }
        // Rewinding after the end means "stay on this episode".
        if (ended && msg.currentTime < msg.duration - 10) {
          ended = false
          setCountdown(null)
        }
        // Nothing is saved until resuming is settled, so the old position can't be lost.
        if (started && !ended && !target && msg.currentTime > minimum && now - lastSave > 4000) {
          if (!lastSave) {
            // Starting a show you planned to watch moves it to "Watching".
            const listed = myList.get().find((x) => x.id === m.id)
            if (listed && (listed.status ?? 'planning') === 'planning') setStatus(m.id, 'watching')
          }
          lastSave = now
          saveProgress(saveable(m), ep, msg.currentTime, msg.duration)
        }
      }
      if (msg.type === 'ended' && !ended) {
        ended = true
        target = 0
        const d = history.get()[m.id]?.duration || 1
        saveProgress(saveable(m), ep, d, d)
        // Continue watching should now offer the next episode.
        if (ep < airedCount(m)) saveProgress(saveable(m), ep + 1, 0, 0)
        if (m.status === 'FINISHED' && ep === airedCount(m) && myList.get().some((x) => x.id === m.id)) setStatus(m.id, 'completed')
        if (prefs.get().autoNext && ep < airedCount(m)) setCountdown(5)
      }
      if (msg.type === 'fullscreen' && msg.request === 'enter') wrap.current?.requestFullscreen().then(tellFullscreen, tellFullscreen)
      if (msg.type === 'fullscreen' && msg.request === 'exit') document.exitFullscreen().then(tellFullscreen, tellFullscreen)
    }
    addEventListener('message', onMessage)
    document.addEventListener('fullscreenchange', tellFullscreen)
    return () => {
      removeEventListener('message', onMessage)
      document.removeEventListener('fullscreenchange', tellFullscreen)
    }
  }, [m, ep, playable])

  if (error) return <Failed message={error} retry={reload} />
  if (!m) return <div className="watch"><div className="player skeleton" /></div>
  if (m.isAdult && !consent) return <AgeGate onContinue={() => setConsent(true)} />

  const info = episodeInfo(m).get(ep)
  const toggle = (key: 'autoNext' | 'autoSkip') => {
    const on = !settings[key]
    prefs.set({ ...settings, [key]: on })
    if (key === 'autoSkip') send({ type: 'autoskip', on })
    else send({ type: 'autonext', on })
  }

  return (
    <>
      <div className="backdrop dim"><div className="backdrop-blur" style={{ backgroundImage: `url(${m.coverImage.extraLarge})` }} /></div>
      <div className="watch">
        <div className="stage">
          <Link to={`/anime/${m.id}`} className="back glass"><ChevronLeft size={16} /> {titleOf(m)}</Link>
          <div className="player" ref={wrap}>
            {!mal || !playable || (tracks && !track) ? (
              <div className="unavailable">
                <h3>{validEp ? `Episode ${ep} isn't available yet` : 'That episode doesn’t exist'}</h3>
                <p>The current video provider has no stream listed for this episode. Episode numbers come from AniList and can appear even when the provider has no playable video.</p>
                <Link to={`/anime/${m.id}`} className="btn glass-dark">Back to details</Link>
              </div>
            ) : !track ? (
              <div className="unavailable"><div className="spinner" /></div>
            ) : (
              <iframe key={`${id}-${ep}-${track}-${reloads}`} tabIndex={shield ? -1 : 0} ref={frame} src={src} title={`${titleOf(m)} episode ${ep}`} allow="fullscreen; autoplay" allowFullScreen
                referrerPolicy="origin"
                onLoad={() => send({ type: 'fullscreen', active: document.fullscreenElement === wrap.current })} />
            )}
            {shield && mal && playable && track && (
              <Shield key={`${id}-${ep}-${track}`} frame={frame} wrap={wrap} origin={ORIGIN} send={send} autoSkip={settings.autoSkip}
                attempt={reloads} onNext={ep < total ? () => go(ep + 1) : undefined} reloaded={reloads > 0} onReload={() => setReloads((n) => n + 1)}
                onUsePlayer={noAd === 'on' ? undefined : () => prefs.set({ ...settings, shield: false })} />
            )}
            <AnimatePresence>
              {countdown !== null && (
                <motion.div className="upnext glass-dark" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                  <span>Episode {ep + 1} in {countdown}</span>
                  <button className="btn primary" onClick={() => go(ep + 1)}>Play now</button>
                  <button className="btn glass-dark" onClick={() => setCountdown(null)}>Cancel</button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          <div className="controls glass">
            <div className="now">
              <h2>Episode {validEp ? ep : '—'}</h2>
              {info?.title && <p>{info.title}</p>}
            </div>
            <Segmented id="track" value={track ?? settings.track} onChange={(t) => prefs.set({ ...settings, track: t })} options={[
              { value: 'sub', label: 'Sub', disabled: tracks?.sub === false }, { value: 'hsub', label: 'Hard sub', disabled: tracks?.hsub === false },
              { value: 'dub', label: 'Dub', disabled: tracks?.dub === false }]} />
            <button className="btn glass options" onClick={() => setOptions(true)}><SlidersHorizontal size={16} /> Playback</button>
            <div className="step">
              <button className="btn glass" disabled={!validEp || ep <= 1} onClick={() => go(ep - 1)} title="Previous episode (P)"><SkipBack size={16} /> Previous</button>
              <button className="btn primary" disabled={!validEp || ep >= total} onClick={() => go(ep + 1)} title="Next episode (N)">Next <SkipForward size={16} /></button>
            </div>
          </div>
          {m.nextAiringEpisode && <NextEpisode episode={m.nextAiringEpisode.episode} airingAt={m.nextAiringEpisode.airingAt} />}
        </div>
        <AnimatePresence>
          {options && (
            <Sheet title="Playback" onClose={() => setOptions(false)}>
              <div className="sheet-rows">
                <button className="switch-row" onClick={() => toggle('autoNext')} role="switch" aria-checked={settings.autoNext}>Play the next episode automatically <i className={settings.autoNext ? 'switch on' : 'switch'} /></button>
                <button className="switch-row" onClick={() => toggle('autoSkip')} role="switch" aria-checked={settings.autoSkip}>Skip intros and outros <i className={settings.autoSkip ? 'switch on' : 'switch'} /></button>
                {noAd === 'choice' && (
                  <>
                    <button className="switch-row" onClick={() => prefs.set({ ...settings, shield: !settings.shield })} role="switch" aria-checked={settings.shield}>No-ad player <i className={settings.shield ? 'switch on' : 'switch'} /></button>
                    <p className="shield-hint">Blocks popup ads with our own controls. Turn it off for the player’s quality and speed menus; tapping the video may then open ads.</p>
                  </>
                )}
              </div>
            </Sheet>
          )}
        </AnimatePresence>
        <aside className="side glass">
          <h3>Episodes</h3>
          <Episodes key={m.id} anime={m} current={ep} compact />
        </aside>
      </div>
      <Seasons anime={m} />
    </>
  )
}
