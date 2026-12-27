import { useSyncExternalStore } from 'react'

// One shared one-second clock for every countdown on the page.
let now = Date.now()
const listeners = new Set<() => void>()
let timer: ReturnType<typeof setInterval> | undefined
function subscribe(l: () => void) {
  now = Date.now()
  listeners.add(l)
  timer ??= setInterval(() => { now = Date.now(); listeners.forEach((f) => f()) }, 1000)
  return () => {
    listeners.delete(l)
    if (!listeners.size) { clearInterval(timer); timer = undefined }
  }
}

/** `airingAt` is in seconds. With `short`, the text only changes (and re-renders) once a minute. */
export function useCountdown(airingAt: number, short = false) {
  return useSyncExternalStore(subscribe, () => {
    const left = Math.floor(airingAt - now / 1000)
    if (left <= 0) return ''
    const d = Math.floor(left / 86400), h = Math.floor((left % 86400) / 3600), m = Math.floor((left % 3600) / 60), s = left % 60
    const two = (n: number) => String(n).padStart(2, '0')
    if (short) return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${Math.max(m, 1)}m`
    return `${d ? `${d}d ` : ''}${two(h)}h ${two(m)}m ${two(s)}s`
  })
}

export function Countdown({ airingAt, short, prefix = '', done = 'Out now' }: { airingAt: number; short?: boolean; prefix?: string; done?: string }) {
  const text = useCountdown(airingAt, short)
  return <span className="countdown">{text ? prefix + text : done}</span>
}

export function NextEpisode({ episode, airingAt }: { episode: number; airingAt: number }) {
  const when = new Date(airingAt * 1000).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
  return (
    <div className="next-ep">
      <small>Episode {episode} in</small>
      <b><Countdown airingAt={airingAt} done="Aired — should appear soon" /></b>
      <small>{when}</small>
    </div>
  )
}
