import { useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'motion/react'
import { Play } from 'lucide-react'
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
        <button className="switch-row mine-only" role="switch" aria-checked={settings.mineOnly} onClick={() => prefs.set({ ...settings, mineOnly: !settings.mineOnly })}>
          My shows only <i className={settings.mineOnly ? 'switch on' : 'switch'} />
        </button>
      )}
      {error && <Failed message={error} retry={reload} />}
      {!data && !error && Array.from({ length: preview ? 4 : 8 }, (_, i) => <div key={i} className="slot skeleton" />)}
      {rows && !rows.length && <p className="empty">{onlyMine ? 'None of your shows air on this day.' : 'Nothing scheduled.'}</p>}
      {rows?.map((x) => {
        const aired = !x.estimated && x.airingAt <= Date.now() / 1000
        return (
          <Link key={`${x.media.id}-${x.episode}`} className={aired ? 'slot aired' : 'slot'} to={aired ? `/watch/${x.media.id}/${x.episode}` : `/anime/${x.media.id}`}>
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
        )
      })}
    </div>
  )
}
