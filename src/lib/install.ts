import { useSyncExternalStore } from 'react'

type InstallPrompt = Event & { prompt: () => Promise<void> }
let offered: InstallPrompt | null = null
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

// The browser fires this early and only once, so it is caught when the app starts.
export function watchInstall() {
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); offered = e as InstallPrompt; emit() })
  addEventListener('appinstalled', () => { offered = null; emit() })
}
export const useCanInstall = () => useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), () => !!offered)
export async function install() {
  const prompt = offered
  offered = null
  emit()
  await prompt?.prompt()
}

/** iPhones have no install button: the only way is through the Share menu. */
export const needsIosHint = () =>
  (/iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1))
  && !(navigator as Navigator & { standalone?: boolean }).standalone && !matchMedia('(display-mode: standalone)').matches
