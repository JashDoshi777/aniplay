import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { X } from 'lucide-react'
import { hideToast, useToast } from '../lib/toast'

/** Stays until it is used, dismissed, replaced, or you move to another page. */
export default function Toast() {
  const toast = useToast()
  const { pathname } = useLocation()
  useEffect(() => hideToast(), [pathname])
  return (
    <div className="toast-slot" role="status">
      <AnimatePresence>
        {toast && (
          <motion.div key={toast.id} className="toast glass-dark" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 24 }}>
            <span>{toast.text}</span>
            {toast.undo && <button className="toast-undo" onClick={() => { toast.undo!(); hideToast() }}>Undo</button>}
            <button onClick={hideToast} aria-label="Dismiss"><X size={16} /></button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
