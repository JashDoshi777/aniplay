// Builds public/search-index.json: the most popular titles, searched in the browser on every keystroke.
// Run with `npm run index` now and then to pick up new shows.
import { rename, writeFile } from 'node:fs/promises'

const PAGES = 100 // AniList stops at 5,000 results
const COVERS = 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/'
const query = `query($page:Int){Page(page:$page,perPage:50){pageInfo{hasNextPage}
  media(type:ANIME,isAdult:false,sort:POPULARITY_DESC){id title{romaji english} synonyms format seasonYear startDate{year}
  episodes averageScore genres coverImage{medium color}}}}`

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function fetchPage(page) {
  for (let attempt = 0; attempt < 6; attempt++) {
    const res = await fetch('https://graphql.anilist.co', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, variables: { page } }),
      signal: AbortSignal.timeout(20_000),
    }).catch(() => null)
    if (res?.ok) return (await res.json()).data.Page
    await sleep((Number(res?.headers.get('Retry-After')) || 15) * 1000)
  }
  throw new Error(`Gave up on page ${page}`)
}

const latin = (s) => /^[\p{Script=Latin}\p{N}\p{P}\p{S}\s]+$/u.test(s)
const rows = []
const seen = new Set()
for (let page = 1; page <= PAGES; page++) {
  const d = await fetchPage(page)
  for (const m of d.media) {
    if (seen.has(m.id)) continue
    seen.add(m.id)
    // Row layout must match `toEntry` in src/lib/search.ts.
    rows.push([
      m.id,
      m.title.english ?? '',
      m.title.romaji ?? '',
      m.synonyms.filter(latin).slice(0, 5),
      m.format ?? '',
      m.seasonYear ?? m.startDate.year ?? 0,
      m.episodes ?? 0,
      m.averageScore ?? 0,
      m.genres.slice(0, 3),
      (m.coverImage.medium ?? '').replace(COVERS, ''),
      m.coverImage.color ?? '',
    ])
  }
  if (page % 10 === 0) console.log(`page ${page}: ${rows.length} titles`)
  if (!d.pageInfo.hasNextPage) break
  await sleep(2200) // stay under 30 requests a minute
}

if (rows.length < 1000) throw new Error(`Only ${rows.length} titles; keeping the old index`)
const out = new URL('../public/search-index.json', import.meta.url)
await writeFile(new URL('../public/search-index.tmp', import.meta.url), JSON.stringify(rows))
await rename(new URL('../public/search-index.tmp', import.meta.url), out)
console.log(`Wrote ${rows.length} titles`)
