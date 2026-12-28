/** How far through an episode, from 0 to 1. */
export const watchedShare = (p: { position: number; duration: number }) => (p.duration > 0 ? Math.min(Math.max(p.position / p.duration, 0), 1) : 0)

/** "12 min left", or nothing for an episode that hasn't been started. */
export function timeLeft(p: { position: number; duration: number }) {
  if (!(p.duration > 0) || p.position <= 0) return ''
  if (watchedShare(p) > 0.9) return 'Finished'
  return `${Math.max(1, Math.round((p.duration - p.position) / 60))} min left`
}
