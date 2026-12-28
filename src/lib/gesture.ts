/** Which part of the video was tapped: the outer thirds skip, the middle doesn't. */
export const tapZone = (x: number, width: number): -1 | 0 | 1 => (x < width / 3 ? -1 : x > (width * 2) / 3 ? 1 : 0)

/** -1 or 1 for a sideways swipe, 0 for a tap or an up-and-down scroll. */
export const swipeDirection = (dx: number, dy: number): -1 | 0 | 1 => (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5 ? 0 : dx < 0 ? 1 : -1)

const depth = (path: string) => (path.startsWith('/watch/') ? 2 : path.startsWith('/anime/') ? 1 : 0)
/** 1 when going further in, -1 when coming back out, 0 between pages on the same level. */
export const slideDirection = (from: string, to: string) => Math.sign(depth(to) - depth(from))
