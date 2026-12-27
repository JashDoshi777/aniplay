import type { Media } from './anilist'
import type { Entry } from './search'

/** A search index entry in the shape a poster card needs. */
export const asMedia = (e: Entry): Media => {
  const cover = e.cover.replace(/\/cover\/(small|medium)\//, '/cover/large/')
  return {
    id: e.id, idMal: null, title: { english: e.title, romaji: e.title }, coverImage: { extraLarge: cover, large: cover, color: e.color },
    bannerImage: null, format: e.format || null, status: '', episodes: e.episodes || null, seasonYear: e.year || null, season: null,
    startDate: { year: e.year || null, month: null }, averageScore: e.score || null, genres: e.genres, description: null, nextAiringEpisode: null,
  }
}
