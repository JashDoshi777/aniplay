import { persisted } from './store'
import { DEFAULTS, parseConfig, type SiteConfig } from './siteConfig'

const env = import.meta.env
const saved = persisted<SiteConfig>('aniplay:site', DEFAULTS)
let last: SiteConfig | undefined, parsed = DEFAULTS
/** The current settings. The same object until they change. */
export const site = () => {
  if (saved.get() !== last) parsed = parseConfig((last = saved.get()))
  return parsed
}
export const useSite = () => { saved.use(); return site() }
export const setSite = (c: SiteConfig) => saved.set(c)

/** Read without signing in, so visitors don't have to load Firebase for it. */
export async function loadSite() {
  if (!env.VITE_FIREBASE_PROJECT_ID) return
  try {
    const res = await fetch(`https://firestore.googleapis.com/v1/projects/${env.VITE_FIREBASE_PROJECT_ID}/databases/(default)/documents/config/site?key=${env.VITE_FIREBASE_API_KEY}`, { signal: AbortSignal.timeout(8000) })
    if (res.status === 404) return setSite(DEFAULTS)
    if (!res.ok) return // rules not published yet: keep what we have
    const next = parseConfig(JSON.parse((await res.json()).fields.json.stringValue))
    if (JSON.stringify(next) !== JSON.stringify(site())) setSite(next)
  } catch { /* offline: keep what we have */ }
}

export function watchSite() {
  void loadSite()
  setInterval(() => void loadSite(), 5 * 60_000)
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void loadSite() })
}
