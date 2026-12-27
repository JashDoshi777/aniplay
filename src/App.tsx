import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import Nav from './components/Nav'
import Search from './components/Search'
import Home from './pages/Home'
import ErrorBoundary from './components/ErrorBoundary'
import NotFound from './pages/NotFound'
import { useScrollMemory } from './lib/scroll'
import { loadIndex } from './lib/search'

const Browse = lazy(() => import('./pages/Browse'))
const Anime = lazy(() => import('./pages/Anime'))
const Watch = lazy(() => import('./pages/Watch'))
const MyList = lazy(() => import('./pages/MyList'))
const Schedule = lazy(() => import('./pages/Schedule'))
const Profile = lazy(() => import('./pages/Profile'))

export default function App() {
  const location = useLocation()
  const [searching, setSearching] = useState(false)
  // Changing episode keeps the watch page mounted, so fullscreen survives.
  const pageKey = location.pathname.startsWith('/watch/') ? location.pathname.split('/').slice(0, 3).join('/') : location.pathname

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

  // Have the search index ready before the first keystroke, without slowing the first paint.
  useEffect(() => {
    const t = setTimeout(() => void loadIndex().catch(() => {}), 1500)
    return () => clearTimeout(t)
  }, [])

  return (
    <>
      <Nav onSearch={() => setSearching(true)} />
      <AnimatePresence mode="wait">
        <motion.main key={pageKey} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.22 }}>
          <ErrorBoundary>{/* inside the keyed page, so navigating away clears an error */}
          <Suspense fallback={<div className="page"><div className="skeleton line" /></div>}>
          <Routes location={location}>
            <Route path="/" element={<Home />} />
            <Route path="/browse" element={<Browse />} />
            <Route path="/anime/:id" element={<Anime />} />
            <Route path="/watch/:id/:ep" element={<Watch />} />
            <Route path="/list" element={<MyList />} />
            <Route path="/schedule" element={<Schedule />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
          </Suspense>
          </ErrorBoundary>
        </motion.main>
      </AnimatePresence>
      <AnimatePresence>{searching && <Search onClose={closeSearch} />}</AnimatePresence>
    </>
  )
}
