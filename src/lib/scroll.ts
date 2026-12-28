import { useEffect, useLayoutEffect } from 'react'
import { useLocation, useNavigationType } from 'react-router-dom'

const positions = new Map<string, number>()
let back = false
// Pages can't ask the router this: inside the animated <Routes> everything reports "POP".
export const cameBack = () => back

/** New pages start at the top; "back" returns to where you were. */
export function useScrollMemory() {
  const { key, pathname } = useLocation()
  const type = useNavigationType()

  useEffect(() => { window.history.scrollRestoration = 'manual' }, [])
  // A layout effect, so it is detached before the next page scrolls to the top.
  useLayoutEffect(() => {
    const save = () => positions.set(key, scrollY)
    addEventListener('scroll', save, { passive: true })
    return () => removeEventListener('scroll', save)
  }, [key])

  useLayoutEffect(() => {
    back = type === 'POP' && key !== 'default' // the first page opened is also "POP"
    const target = type === 'POP' ? positions.get(key) : undefined
    if (target === undefined) return void scrollTo(0, 0)
    // The page fills in after its data arrives, so wait until it is tall enough.
    let frame = 0
    const until = performance.now() + 3000
    const stop = () => cancelAnimationFrame(frame)
    const attempt = () => {
      const reachable = document.documentElement.scrollHeight - innerHeight >= target
      if (reachable || performance.now() > until) return scrollTo(0, target)
      frame = requestAnimationFrame(attempt)
    }
    frame = requestAnimationFrame(() => setTimeout(attempt, 250)) // after the page transition
    const events = ['wheel', 'touchstart', 'keydown'] as const
    events.forEach((n) => addEventListener(n, stop, { once: true, passive: true }))
    return () => { stop(); events.forEach((n) => removeEventListener(n, stop)) }
  }, [pathname]) // filter changes on the same page must not move the view
}
