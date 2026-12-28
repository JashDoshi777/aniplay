import { Fragment, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { cameBack } from '../lib/scroll'
import { motion } from 'motion/react'
import { CalendarPlus, Play } from 'lucide-react'
import { calendarFile } from '../lib/calendar'
import { download } from '../lib/download'
import { showToast } from '../lib/toast'
import { fetchScheduleWithEstimates, formatName, titleOf, useAsync } from '../lib/anilist'
import { Countdown } from './Countdown'
import { Failed, Img } from './Cards'
import { history, myList, prefs } from '../lib/store'

const startOfDay = (offset: number) => {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() + offset)
  return d
}

/** `preview` shows just the next few upcoming episodes (used on the home page). */
export default function Schedule({ preview }: { preview?: boolean }) {
  const [day, setDay] = useState(0)
  const date = startOfDay(day)
  const from = date.getTime() / 1000, to = startOfDay(day + (preview ? 2 : 1)).getTime() / 1000
  const { data, error, reload } = useAsync(() => fetchScheduleWithEstimates(from, to), [from, to])
  const nowSec = Date.now() / 1000
  const settings = prefs.use(), list = myList.use(), hist = history.use()
  const mine = new Set([...list.filter((x) => x.status !== 'dropped').map((x) => x.id), ...Object.values(hist).map((p) => p.id)])
  const onlyMine = !preview && settings.mineOnly
  const rows = preview ? data?.filter((x) => x.airingAt > nowSec).slice(0, 6) : onlyMine ? data?.filter((x) => mine.has(x.media.id)) : data

  // Today opens at what's on next, unless you are coming back to where you already were.
  const now = useRef<HTMLDivElement>(null)
  const opened = useRef(false)
  const upNext = !preview && day === 0 ? rows?.findIndex((x) => x.airingAt > nowSec) ?? -1 : -1
  useEffect(() => {
    if (preview || opened.current || !rows?.length) return
    const t = setTimeout(() => { // after the page transition and the new-page scroll to the top
      opened.current = true
      if (!cameBack()) now.current?.scrollIntoView({ block: 'start' })
    }, 350)
    return () => clearTimeout(t)
  }, [!!rows?.length])

  const [saving, setSaving] = useState(false)
  const toCalendar = async () => {
    setSaving(true)
    try {
      const start = Math.floor(Date.now() / 1000)
      const coming = (await fetchScheduleWithEstimates(start, start + 7 * 86_400)).filter((x) => mine.has(x.media.id) && x.airingAt > start)
      if (!coming.length) showToast('None of your shows air in the next week.')
      else download('aniplay-episodes.ics', 'text/calendar', calendarFile(coming.map((x) => ({ id: x.media.id, episode: x.episode, title: titleOf(x.media), airingAt: x.airingAt, estimated: x.estimated })), location.origin))
    } catch {
      showToast('Couldn’t load the schedule. Try again.')
    }
    setSaving(false)
  }

  return (
    <div className="schedule">
      {!preview && (
        <div className="days">
          {[-2, -1, 0, 1, 2, 3, 4, 5, 6].map((i) => {
            const d = startOfDay(i)
            return (
              <button key={i} className={i === day ? 'on' : ''} onClick={() => setDay(i)}>
                {i === day && <motion.span layoutId="day-pill" />}
                <b>{i === 0 ? 'Today' : i === -1 ? 'Yesterday' : d.toLocaleDateString(undefined, { weekday: 'short' })}</b>
                <small>{d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</small>
              </button>
            )
          })}
        </div>
      )}
      {!preview && (
        <div className="schedule-tools">
          <button className="btn glass" disabled={!mine.size || saving} onClick={toCalendar}><CalendarPlus size={16} /> {saving ? 'Preparing…' : 'Add my shows to calendar'}</button>
          <button className="switch-row mine-only" role="switch" aria-checked={settings.mineOnly} onClick={() => prefs.set({ ...settings, mineOnly: !settings.mineOnly })}>
            My shows only <i className={settings.mineOnly ? 'switch on' : 'switch'} />
          </button>
        </div>
      )}
      {error && <Failed message={error} retry={reload} />}
      {!data && !error && Array.from({ length: preview ? 4 : 8 }, (_, i) => <div key={i} className="slot skeleton" />)}
      {rows && !rows.length && <p className="empty">{onlyMine ? 'None of your shows air on this day.' : 'Nothing scheduled.'}</p>}
      {rows?.map((x, i) => {
        const aired = !x.estimated && x.airingAt <= Date.now() / 1000
        return (
          <Fragment key={`${x.media.id}-${x.episode}`}>
          {i === upNext && i > 0 && <div ref={now} className="now-line">Up next</div>}
          <Link className={aired ? 'slot aired' : 'slot'} to={aired ? `/watch/${x.media.id}/${x.episode}` : `/anime/${x.media.id}`}>
            <time>{new Date(x.airingAt * 1000).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}</time>
            <Img src={x.media.coverImage.large} color={x.media.coverImage.color} />
            <span className="slot-title">
              <strong>{titleOf(x.media)}</strong>
              <small>{formatName(x.media.format)} · Episode {x.episode}{x.estimated && <em>Estimated</em>}</small>
            </span>
            <span className="slot-when">
              {aired ? <><Play size={14} fill="currentColor" /> Watch</> : <Countdown airingAt={x.airingAt} prefix="in " done={x.estimated ? 'Not confirmed' : 'Aired'} />}
            </span>
          </Link>
          </Fragment>
        )
      })}
    </div>
  )
}
