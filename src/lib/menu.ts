import { useRef, useSyncExternalStore, type MouseEvent, type PointerEvent, type ReactNode } from 'react'

export interface Action { label: string; icon: ReactNode; run: () => void }
export interface Menu { id: number; title: string; actions: Action[] }
let current: Menu | null = null
let next = 0
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

export const openMenu = (title: string, actions: Action[]) => { current = { id: ++next, title, actions }; emit() }
export const closeMenu = () => { if (current) { current = null; emit() } }
export const useMenu = () => useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), () => current)

/** Lifting the finger after a long press must not also act on whatever is now under it. */
function swallowRelease() {
  // Phones send mousedown on release too, and that alone would close the menu's backdrop.
  const events = ['mousedown', 'mouseup', 'click'] as const
  const stop = (e: Event) => { e.preventDefault(); e.stopPropagation() }
  events.forEach((n) => addEventListener(n, stop, true))
  const lifted = () => {
    removeEventListener('pointerup', lifted, true)
    removeEventListener('pointercancel', lifted, true)
    setTimeout(() => events.forEach((n) => removeEventListener(n, stop, true)), 400)
  }
  addEventListener('pointerup', lifted, true)
  addEventListener('pointercancel', lifted, true)
}

/** Press and hold with a finger or pen. A mouse keeps its normal right-click menu. */
export function useLongPress(run: () => void) {
  const press = useRef<{ timer: number; x: number; y: number } | null>(null)
  const touch = useRef(false)
  const cancel = () => { if (press.current) clearTimeout(press.current.timer); press.current = null }
  return {
    onPointerDown: (e: PointerEvent) => {
      cancel()
      touch.current = e.pointerType !== 'mouse'
      if (!touch.current) return
      press.current = { x: e.clientX, y: e.clientY, timer: window.setTimeout(() => { press.current = null; swallowRelease(); navigator.vibrate?.(12); run() }, 450) }
    },
    onPointerMove: (e: PointerEvent) => { if (press.current && Math.hypot(e.clientX - press.current.x, e.clientY - press.current.y) > 8) cancel() },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onPointerLeave: cancel,
    onContextMenu: (e: MouseEvent) => { if (touch.current) e.preventDefault() },
  }
}
