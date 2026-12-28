// Settings the admin page controls. Pure, so it can be tested without a browser.

export interface Pick { id: number; title: string }
export const HOME_SECTIONS = [
  ['continue', 'Continue watching'], ['newForYou', 'New episodes for you'], ['forYou', 'For you'], ['top10', 'Top 10'],
  ['latest', 'New episodes'], ['trending', 'Trending now'], ['season', 'Popular this season'], ['airing', 'Airing next'],
  ['genres', 'Explore by genre'], ['popular', 'All-time favourites'], ['top', 'Highest rated'], ['movies', 'Movie night'], ['upcoming', 'Coming soon'],
] as const
export type Section = (typeof HOME_SECTIONS)[number][0]

export interface SiteConfig {
  announcement: { on: boolean; text: string; link: string }
  maintenance: { on: boolean; message: string }
  features: { signIn: boolean; schedule: boolean; trailers: boolean; import: boolean; adult: boolean }
  /** choice: each viewer decides. on/off: decided for everyone. */
  noAd: 'choice' | 'on' | 'off'
  hiddenSections: Section[]
  featured: Pick[]
  blocked: Pick[]
}

export const DEFAULTS: SiteConfig = {
  announcement: { on: false, text: '', link: '' },
  maintenance: { on: false, message: '' },
  features: { signIn: true, schedule: true, trailers: true, import: true, adult: true },
  noAd: 'choice',
  hiddenSections: [],
  featured: [],
  blocked: [],
}

const obj = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '')
const flag = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback)
const picks = (v: unknown, max: number): Pick[] =>
  (Array.isArray(v) ? v : [])
    .map((x) => ({ id: Number(obj(x).id), title: text(obj(x).title, 200) }))
    .filter((x) => Number.isInteger(x.id) && x.id > 0)
    .slice(0, max)
// A link may point inside the site or to a secure address, never at a script.
const link = (v: unknown) => (/^(https:\/\/|\/(?!\/))/.test(text(v, 500)) ? text(v, 500) : '')

/** Anything missing or malformed falls back to the default, so a bad save can't break the site. */
export function parseConfig(raw: unknown): SiteConfig {
  const c = obj(raw), a = obj(c.announcement), m = obj(c.maintenance), f = obj(c.features)
  return {
    announcement: { on: flag(a.on, false), text: text(a.text, 240), link: link(a.link) },
    maintenance: { on: flag(m.on, false), message: text(m.message, 400) },
    features: {
      signIn: flag(f.signIn, true), schedule: flag(f.schedule, true), trailers: flag(f.trailers, true),
      import: flag(f.import, true), adult: flag(f.adult, true),
    },
    noAd: c.noAd === 'on' || c.noAd === 'off' ? c.noAd : 'choice',
    hiddenSections: HOME_SECTIONS.map(([k]) => k).filter((k) => Array.isArray(c.hiddenSections) && c.hiddenSections.includes(k)),
    featured: picks(c.featured, 6),
    blocked: picks(c.blocked, 500),
  }
}

export const allowed = (c: SiteConfig, id: number, isAdult?: boolean) =>
  !c.blocked.some((b) => b.id === id) && (c.features.adult || !isAdult)

/** Drops hidden titles from any AniList answer, however deeply they're nested. */
export function visible<T>(c: SiteConfig, data: T): T {
  if (!c.blocked.length && c.features.adult) return data
  const blocked = new Set(c.blocked.map((b) => b.id))
  const hidden = (x: unknown) => {
    const o = obj(x), media = obj(o.media ?? o.mediaRecommendation ?? o)
    // Only anime have a title object; characters and studios share the id space.
    return typeof media.title === 'object' && (blocked.has(media.id as number) || (!c.features.adult && media.isAdult === true))
  }
  const walk = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.filter((x) => !hidden(x)).map(walk)
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]))
    return v
  }
  return walk(data) as T
}
