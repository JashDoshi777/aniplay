import { useEffect, useRef } from 'react'

type Watcher = { onclose: (() => void) | null; destroy(): void }

// Lets Android's Back button close an open overlay instead of leaving the page.
// Browsers without CloseWatcher keep their normal Back behaviour.
export function useCloseRequest(onClose: () => void) {
  const latest = useRef(onClose)
  latest.current = onClose
  useEffect(() => {
    const Native = (window as unknown as { CloseWatcher?: new () => Watcher }).CloseWatcher
    if (!Native) return
    const watcher = new Native()
    watcher.onclose = () => latest.current()
    return () => watcher.destroy()
  }, [])
}
