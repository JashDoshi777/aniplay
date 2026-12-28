import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import Nav from './components/Nav'
import Search from './components/Search'
import Toast from './components/Toast'
import MenuHost from './components/MenuHost'
import { slideDirection } from './lib/gesture'
import { flightTo } from './lib/flight'
import Notices from './components/Notices'
import { useSite } from './lib/site'
import Home from './pages/Home'
import ErrorBoundary from './components/ErrorBoundary'
import NotFound from './pages/NotFound'
import { useScrollMemory } from './lib/scroll'
import { loadIndex } from './lib/search'

// Going further in slides from the right and coming back from the left; everything else fades.
const page = {
  from: (dir: number) => (dir ? { opacity: 0, x: dir * 36, y: 0 } : { opacity: 0, x: 0, y: 14 }),
  here: { opacity: 1, x: 0, y: 0 },
  gone: { opacity: 0 },
}

const Browse = lazy(() => import('./pages/Browse'))
const Anime = lazy(() => import('./pages/Anime'))
const Watch = lazy(() => import('./pages/Watch'))
const MyList = lazy(() => import('./pages/MyList'))
const Schedule = lazy(() => import('./pages/Schedule'))
const Profile = lazy(() => import('./pages/Profile'))
const Admin = lazy(() => import('./pages/Admin'))

export default function App() {
  const location = useLocation()
  const [searching, setSearching] = useState(false)
  // Changing episode keeps the watch page mounted, so fullscreen survives.
  const pageKey = location.pathname.startsWith('/watch/') ? location.pathname.split('/').slice(0, 3).join('/') : location.pathname

  const path = useRef({ now: location.pathname, dir: 0 })
  if (path.current.now !== location.pathname) {
    const phone = matchMedia('(max-width: 760px)').matches
    path.current = { now: location.pathname, dir: phone && !flightTo(location.pathname) ? slideDirection(path.current.now, location.pathname) : 0 }
  }
  const dir = path.current.dir

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName)
      if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !typing)) {
        e.preventDefault()
        setSearching(true)
      }
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => setSearching(false), [location.pathname])
  const closeSearch = useCallback(() => setSearching(false), [])
  useScrollMemory()
  const config = useSite()
  // The admin pages stay open during maintenance, or nobody could switch it off.
  const closed = config.maintenance.on && !location.pathname.startsWith('/admin')

  // Have the search index ready before the first keystroke, without slowing the first paint.
  useEffect(() => {
    const t = setTimeout(() => void loadIndex().catch(() => {}), 1500)
    return () => clearTimeout(t)
  }, [])

  return (
    <>
      <Nav onSearch={() => setSearching(true)} />
      <Notices />
      <AnimatePresence mode="wait" custom={dir}>
        <motion.main key={pageKey} custom={dir} variants={page} initial="from" animate="here" exit="gone" transition={{ duration: 0.22 }}>
          <ErrorBoundary>{/* inside the keyed page, so navigating away clears an error */}
          <Suspense fallback={<div className="page"><div className="skeleton line" /></div>}>
          {closed ? (
            <div className="page"><div className="failed glass"><h2>Back soon</h2><p>{config.maintenance.message || 'Aniplay is being worked on.'}</p></div></div>
          ) : (
          <Routes location={location}>
            <Route path="/" element={<Home />} />
            <Route path="/browse" element={<Browse />} />
            <Route path="/anime/:id" element={<Anime />} />
            <Route path="/watch/:id/:ep" element={<Watch />} />
            <Route path="/list" element={<MyList />} />
            <Route path="/schedule" element={config.features.schedule ? <Schedule /> : <NotFound />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/admin" element={<Admin />} />
            <Route path="/admin/settings" element={<Admin />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
          )}
          </Suspense>
          </ErrorBoundary>
        </motion.main>
      </AnimatePresence>
      <AnimatePresence>{searching && !closed && <Search onClose={closeSearch} />}</AnimatePresence>
      <MenuHost />
      <Toast />
    </>
  )
}
