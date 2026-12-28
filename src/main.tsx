import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { MotionConfig } from 'motion/react'
import App from './App'
import './styles.css'
import { startCloud } from './lib/cloud'
import { watchSite } from './lib/site'
import { watchInstall } from './lib/install'

void startCloud().catch((e) => console.error('Cloud sync unavailable', e))

watchSite()
watchInstall()

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  addEventListener('load', () => void navigator.serviceWorker.register('/sw.js').catch(() => {}))
}

createRoot(document.getElementById('root')!).render(
  <BrowserRouter>
    <MotionConfig reducedMotion="user" transition={{ type: 'spring', stiffness: 320, damping: 32 }}>
      <App />
    </MotionConfig>
  </BrowserRouter>,
)
