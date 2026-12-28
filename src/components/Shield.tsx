import { useEffect, useState, type MouseEvent, type RefObject } from 'react'
import { Captions, Maximize, Minimize, Pause, Play, RotateCcw, RotateCw, VolumeX } from 'lucide-react'

// The video provider opens ads when its player is tapped. This layer takes the taps itself
// and drives the player with messages, so the player never gets one.

const clock = (t: number) => {
  const s = Math.max(0, Math.floor(t)), h = Math.floor(s / 3600), mm = Math.floor(s / 60) % 60
  return `${h ? `${h}:${String(mm).padStart(2, '0')}` : mm}:${String(s % 60).padStart(2, '0')}`
}

type Props = {
  frame: RefObject<HTMLIFrameElement | null>
  wrap: RefObject<HTMLDivElement | null>
  origin: string
  send: (msg: object) => void
  autoSkip: boolean
  reloaded: boolean
  onReload: () => void
  onUsePlayer?: () => void
  attempt: number
}

export default function Shield({ frame, wrap, origin, send, autoSkip, reloaded, onReload, onUsePlayer, attempt }: Props) {
  const [video, setVideo] = useState({ position: 0, duration: 0, paused: false, muted: false })
  const [shown, setShown] = useState(true)
  const [touched, setTouched] = useState(0)
  const [drag, setDrag] = useState<number | null>(null)
  const [full, setFull] = useState(false)
  // Nothing to control after this long means the video never loaded.
  const [failed, setFailed] = useState(false)
  const [theatre, setTheatre] = useState(false)
  // Uncovered on request: once for sound, or until Done for the player's own subtitle menu.
  const [open, setOpen] = useState<'sound' | 'subtitles' | null>(null)

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== origin || e.source !== frame.current?.contentWindow) return
      const m = e.data
      if (m?.channel !== 'zokoanime') return
      if (m.type === 'error') return setFailed(true)
      if (m.type !== 'state') return
      if (Number(m.duration) > 0) { clearTimeout(giveUp); setFailed(false) }
      setVideo({ position: Number(m.position) || 0, duration: Number(m.duration) || 0, paused: !!m.paused, muted: !!m.muted })
    }
    const giveUp = setTimeout(() => setFailed(true), 20_000)
    addEventListener('message', onMessage)
    const poll = setInterval(() => send({ type: 'state' }), 500)
    const onFull = () => setFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', onFull)
    return () => { removeEventListener('message', onMessage); clearInterval(poll); clearTimeout(giveUp); document.removeEventListener('fullscreenchange', onFull) }
  }, [attempt])

  // Controls get out of the way while the video plays.
  useEffect(() => {
    if (!shown || video.paused || drag !== null) return
    const t = setTimeout(() => setShown(false), 3500)
    return () => clearTimeout(t)
  }, [shown, touched, video.paused, drag !== null])

  // Sound came on after the one tap was let through: cover the player again.
  useEffect(() => { if (open === 'sound' && !video.muted) setOpen(null) }, [open, video.muted])

  const toggle = () => send({ type: video.paused ? 'play' : 'pause' })
  const seek = (to: number) => send({ type: 'seek', time: Math.max(0, to) })
  // iPhones can't make a page element fullscreen, so fill the window instead.
  useEffect(() => {
    const el = wrap.current
    if (!theatre || !el) return
    el.classList.add('theatre')
    document.body.classList.add('in-theatre')
    const escape = (e: KeyboardEvent) => e.key === 'Escape' && setTheatre(false)
    addEventListener('keydown', escape)
    return () => { el.classList.remove('theatre'); document.body.classList.remove('in-theatre'); removeEventListener('keydown', escape) }
  }, [theatre])
  const fullscreen = () => {
    if (!document.fullscreenEnabled) return setTheatre((v) => !v)
    if (document.fullscreenElement) return void document.exitFullscreen()
    wrap.current?.requestFullscreen().then(
      () => (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.('landscape').catch(() => {}),
      () => {})
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement).closest('input, select, textarea, button, a') || document.querySelector('[aria-modal="true"]')) return
      const key = e.key.toLowerCase()
      if (key === ' ' || key === 'k') toggle()
      else if (key === 'arrowleft') seek(video.position - 10)
      else if (key === 'arrowright') seek(video.position + 10)
      else if (key === 'f') fullscreen()
      else return
      e.preventDefault()
      setShown(true); setTouched(Date.now())
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [video])

  const act = (run: () => void) => (e: MouseEvent) => { e.stopPropagation(); setTouched(Date.now()); run() }

  if (open === 'sound') return <button className="shield-note" onClick={() => setOpen(null)}>Tap the video once for sound (an ad may open). Tap here to cancel.</button>
  if (open === 'subtitles') return (
    <div className="shield-note shield-menus">
      <span>Use CC in the player. Taps may open ads.</span>
      <button onClick={() => { setOpen(null); setShown(true); setTouched(Date.now()) }}>Done</button>
    </div>
  )

  if (failed) return (
    <div className="shield-failed" role="alert">
      <strong>This video isn’t loading</strong>
      <p>The video provider didn’t respond. Check your connection, or try again.</p>
      <div>
        <button className="btn primary" onClick={() => { setFailed(false); onReload() }}>Try again</button>
        {onUsePlayer && <button className="btn glass-dark" onClick={onUsePlayer}>Show the provider’s player</button>}
      </div>
    </div>
  )

  const visible = shown || video.paused
  const at = drag ?? video.position
  return (
    <div className={visible ? 'shield on' : 'shield'} onClick={() => { setShown(!visible); setTouched(Date.now()) }}
      onPointerMove={(e) => { if (e.pointerType === 'mouse') { setShown(true); setTouched(Date.now()) } }}>
      {video.muted && (
        <button className="shield-sound" onClick={act(reloaded ? () => setOpen('sound') : onReload)}><VolumeX size={16} /> Turn on sound</button>
      )}
      <div className="shield-mid">
        <button onClick={act(() => seek(video.position - 10))} aria-label="Back 10 seconds"><RotateCcw size={22} /></button>
        <button className="main" onClick={act(toggle)} aria-label={video.paused ? 'Play' : 'Pause'}>
          {video.paused ? <Play size={26} fill="currentColor" /> : <Pause size={26} fill="currentColor" />}
        </button>
        <button onClick={act(() => seek(video.position + 10))} aria-label="Forward 10 seconds"><RotateCw size={22} /></button>
      </div>
      <div className="shield-bar" onClick={(e) => e.stopPropagation()}>
        <span>{clock(at)}</span>
        <input type="range" aria-label="Seek" min={0} max={video.duration || 1} step={1} value={Math.min(at, video.duration || 1)} disabled={!video.duration}
          onChange={(e) => setDrag(Number(e.target.value))}
          onPointerUp={(e) => { seek(Number(e.currentTarget.value)); setDrag(null); setTouched(Date.now()) }}
          onPointerCancel={() => setDrag(null)}
          onKeyUp={(e) => { seek(Number(e.currentTarget.value)); setDrag(null) }} />
        <span>{clock(video.duration)}</span>
        {!autoSkip && <button className="skip" onClick={act(() => seek(video.position + 85))}>+85s</button>}
        <button onClick={act(() => setOpen('subtitles'))} aria-label="Subtitles" title="Subtitles"><Captions size={20} /></button>
        <button onClick={act(fullscreen)} aria-label={full || theatre ? 'Exit fullscreen' : 'Fullscreen'}>{full || theatre ? <Minimize size={19} /> : <Maximize size={19} />}</button>
      </div>
    </div>
  )
}
