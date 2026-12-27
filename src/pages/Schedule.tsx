import Schedule from '../components/Schedule'

export default function SchedulePage() {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
  return (
    <div className="page narrow">
      <h1 className="title">Schedule</h1>
      <p className="note">Japanese broadcast times shown in your time ({zone}). The video can take a few hours longer to appear. “Estimated” means no date has been announced, so it’s shown a week after the last episode.</p>
      <Schedule />
    </div>
  )
}
