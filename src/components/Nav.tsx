import { useEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import { NavLink, Link, useLocation, useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'motion/react'
import { Bookmark, CalendarDays, ChevronLeft, Compass, Home, Moon, Search, Sun, UserRound } from 'lucide-react'
import { theme } from '../lib/store'
import { useNewEpisodes } from '../lib/library'
import Account from './Account'
import { useSite } from '../lib/site'

const links = [
  { to: '/', label: 'Home', Icon: Home },
  { to: '/browse', label: 'Browse', Icon: Compass },
  { to: '/schedule', label: 'Schedule', Icon: CalendarDays },
  { to: '/list', label: 'My List', Icon: Bookmark },
]

function toggleTheme(e: React.MouseEvent) {
  const next = theme.get() === 'dark' ? 'light' : 'dark'
  const apply = () => flushSync(() => { document.documentElement.dataset.theme = next; theme.set(next) })
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return apply()
  const s = document.documentElement.style
  s.setProperty('--tx', `${e.clientX}px`)
  s.setProperty('--ty', `${e.clientY}px`)
  document.startViewTransition(apply)
}

export default function Nav({ onSearch }: { onSearch: () => void }) {
  const mode = theme.use()
  const [scrolled, setScrolled] = useState(false)
  const fresh = useNewEpisodes().length
  const { features } = useSite()
  // Once the page's large title scrolls under the header, a small copy appears there.
  const [heading, setHeading] = useState('')
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const deep = pathname.startsWith('/anime/')
  const back = () => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/'))
  useEffect(() => {
    const f = () => {
      setScrolled(window.scrollY > 24)
      const h = document.querySelector('main h1.title, main .detail h1')
      setHeading(h && h.getBoundingClientRect().bottom < 56 ? h.textContent ?? '' : '')
    }
    f()
    addEventListener('scroll', f, { passive: true })
    return () => removeEventListener('scroll', f)
  }, [pathname])

  const tabs = (group: string, extra: typeof links = []) =>
    [...links.filter((l) => features.schedule || l.to !== '/schedule'), ...extra].map(({ to, label, Icon }) => (
      <NavLink key={to} to={to} end={to === '/'} className="tab">
        {({ isActive }) => (
          <>
            {isActive && <motion.span layoutId={group} className="tab-pill" />}
            <i className="tab-icon">
              <Icon size={18} />
              {to === '/list' && fresh > 0 && <b className="dot" aria-label={`${fresh} with new episodes`}>{fresh > 9 ? '9+' : fresh}</b>}
            </i>
            <span>{label}</span>
          </>
        )}
      </NavLink>
    ))

  return (
    <>
      <header className={scrolled ? 'nav scrolled' : 'nav'}>
        <div className={heading || deep ? 'nav-lead titled' : 'nav-lead'}>
          {deep && <button className="icon-btn glass nav-back" onClick={back} aria-label="Back"><ChevronLeft size={22} /></button>}
          <Link to="/" className="logo"><img src="/logo-mark.png" alt="" />Aniplay</Link>
          <strong className="nav-title" aria-hidden="true">{heading}</strong>
        </div>
        <nav className="tabs glass">{tabs('top-pill')}</nav>
        <div className="nav-actions">
          <motion.button whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.96 }} className="search-trigger glass" onClick={onSearch}>
            <Search size={17} /><span>Search anime</span><kbd>⌘K</kbd>
          </motion.button>
          <motion.button whileHover={{ scale: 1.08 }} whileTap={{ scale: 0.88 }} className="icon-btn glass" onClick={toggleTheme} aria-label="Switch light or dark mode">
            <AnimatePresence mode="wait" initial={false}>
              <motion.i key={mode} initial={{ rotate: -90, scale: 0 }} animate={{ rotate: 0, scale: 1 }} exit={{ rotate: 90, scale: 0 }} transition={{ duration: 0.16 }}>
                {mode === 'dark' ? <Moon size={18} /> : <Sun size={18} />}
              </motion.i>
            </AnimatePresence>
          </motion.button>
          <Account />
        </div>
      </header>
      <nav className="tabbar glass">{tabs('bottom-pill', [{ to: '/profile', label: 'You', Icon: UserRound }])}</nav>
    </>
  )
}
