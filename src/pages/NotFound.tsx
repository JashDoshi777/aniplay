import { Link } from 'react-router-dom'

export default function NotFound() {
  return (
    <div className="failed glass">
      <p>There’s no page here.</p>
      <Link className="btn primary" to="/">Go home</Link>
    </div>
  )
}
