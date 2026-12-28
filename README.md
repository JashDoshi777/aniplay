# Aniplay

A personal anime web player. Metadata comes from AniList; video comes from the Zokoanime embed player.

    npm install
    npm run dev       # http://localhost:5173
    npm test          # run `npm run build` first: the server tests use dist/
    npm run index     # refresh the search index (takes about 4 minutes)

## Production
    npm run build && npm start     # http://localhost:8080 (set PORT to change)

`server.mjs` needs Node 22.18 or newer and no packages. It sends compression, security headers and cache headers,
so a CDN (Cloudflare, CloudFront, …) placed in front of it works without extra rules.
Behind proxies, set `TRUST_PROXY` to how many there are, so the request limit counts visitors and not the proxy. `/healthz` is for health checks.

| Path | Cached for |
| --- | --- |
| `/assets/*` | a year (file names change with content) |
| `/search-index.json` | an hour in browsers, a day on a CDN |
| pages, `/sw.js` | always revalidated |

Anime data is fetched by each visitor straight from AniList and cached in their browser. It is deliberately not
routed through this server: everyone would then share one 30-requests-a-minute limit.

If you use sign-in, add your domain under Firebase: Authentication > Settings > Authorized domains.

## Search
Every keystroke is matched in the browser against `public/search-index.json` (the 5,000 most popular titles;
partial words, abbreviations, small typos). AniList fills in the rest after a short pause.

## Features
- My List with statuses (Watching, Plan to watch, Completed, Dropped) and import from a public AniList username.
- "New episodes for you" and "For you" rows on Home; "My shows only" on the Schedule.
- Mark episodes watched or not watched; Browse filters by season and status; trailers.
- Watch page keys: N next episode, P previous (when the video itself isn't focused).
- Touch: double-tap the sides of the no-ad player to skip 10 seconds; press and hold a poster or episode for a menu; swipe the Home banner and pop-up panels.
- Add upcoming episodes to a calendar (from Schedule or an anime page), add to My List from search, install as an app, and export your list and history (You tab).
- New-episode push notifications are not built: they need a server that knows what each person follows.

## Good to know
- Zokoanime links use MyAnimeList ids (its AniList-id links returned "not found" when tested).
- `server/availability.mjs` answers `/api/available` (does this episode exist?) for both Vite and `server.mjs`. A static-only host would need its own version.
- Skip Intro / Skip Outro buttons are built into the player and show when auto-skip is off, for episodes that have timing data.
- The embedded player is third-party and loads its own ads. It does not run in a sandboxed iframe.
- History and My List stay in your browser unless Firebase is set up (see `.env.example` and `firestore.rules`).

## Deploying on Vercel
`vercel.json` and `api/available.js` provide what `server.mjs` does elsewhere. In the Vercel project,
add the four `VITE_FIREBASE_*` variables from `.env.example` and redeploy (without them there is no
sign-in). In Firebase, add the site's domain under Authentication > Settings > Authorized domains.

## Admin
`/admin` shows usage and site health; `/admin/settings` controls the announcement, maintenance mode,
features, the player, home sections, and pinned or hidden titles.
1. Publish `firestore.rules` in Firestore > Rules.
2. Sign in, open `/admin`, and copy the ID it shows.
3. In Firestore > Data, create the collection `admins` with a document whose ID is that value.

Admins can read every account's saved list and history. Maintenance mode and hidden titles are
applied by the app in the browser, so they are not a security barrier.
