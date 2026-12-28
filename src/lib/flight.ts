/** Carries a tapped poster over to the detail page, so it appears to travel there. */
let flight: { id: number; src: string; box: DOMRect; at: number } | null = null

export const takeOff = (id: number, poster: Element | null) => {
  const img = poster?.querySelector('img')
  flight = poster && img?.currentSrc ? { id, src: img.currentSrc, box: poster.getBoundingClientRect(), at: Date.now() } : null
}
export const flightTo = (path: string) => (flight && path === `/anime/${flight.id}` && Date.now() - flight.at < 1500 ? flight : null)

export function land(el: HTMLElement) {
  const from = flight
  flight = null
  if (!from || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const to = el.getBoundingClientRect()
  if (!to.width || !el.animate) return
  el.animate(
    [{ transformOrigin: 'top left', transform: `translate(${from.box.left - to.left}px, ${from.box.top - to.top}px) scale(${from.box.width / to.width})` }, { transformOrigin: 'top left', transform: 'none' }],
    { duration: 420, easing: 'cubic-bezier(.2, .8, .2, 1)' })
}
