export interface Airing { id: number; episode: number; title: string; airingAt: number; minutes?: number; estimated?: boolean }

const stamp = (seconds: number) => new Date(seconds * 1000).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
const escape = (text: string) => text.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n')

/** An .ics file that any phone or computer calendar can open. */
export function calendarFile(airings: Airing[], origin: string, now = Date.now()) {
  const events = airings.flatMap((a) => [
    'BEGIN:VEVENT',
    `UID:aniplay-${a.id}-${a.episode}`, // the same episode added twice replaces itself
    `DTSTAMP:${stamp(Math.floor(now / 1000))}`,
    `DTSTART:${stamp(a.airingAt)}`,
    `DTEND:${stamp(a.airingAt + (a.minutes ?? 24) * 60)}`,
    `SUMMARY:${escape(`${a.title} · Episode ${a.episode}${a.estimated ? ' (estimated)' : ''}`)}`,
    `URL:${origin}/anime/${a.id}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:New episode', 'TRIGGER:PT0M', 'END:VALARM',
    'END:VEVENT',
  ])
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Aniplay//Schedule//EN', ...events, 'END:VCALENDAR', ''].join('\r\n')
}
