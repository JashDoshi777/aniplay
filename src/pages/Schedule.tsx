import Schedule from '../components/Schedule'

export default function SchedulePage() {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
  return (
    <div className="page narrow">
      <h1 className="title">Schedule</h1>
      <p className="note">Times are in your time zone ({zone}). Video can follow a few hours later.</p>
      <Schedule />
    </div>
  )
}
