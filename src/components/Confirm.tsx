import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { motion } from 'motion/react'
import { useCloseRequest } from '../lib/back'

/** A small iOS-style alert for actions worth a second thought. Cancel is focused, so Enter is safe. */
export default function Confirm({ title, message, action, onConfirm, onClose }: { title: string; message: string; action: string; onConfirm: () => void; onClose: () => void }) {
  useCloseRequest(onClose)
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => { removeEventListener('keydown', onKey); document.body.style.overflow = ''; before?.focus() }
  }, [])
  return createPortal(
    <motion.div className="scrim alert-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={onClose}>
      <motion.div className="alert glass" role="alertdialog" aria-modal="true" aria-label={title} onMouseDown={(e) => e.stopPropagation()} initial={{ scale: 1.08 }} animate={{ scale: 1 }} exit={{ scale: 0.96 }}>
        <h2>{title}</h2>
        <p>{message}</p>
        <div>
          <button autoFocus onClick={onClose}>Cancel</button>
          <button className="danger" onClick={() => { onConfirm(); onClose() }}>{action}</button>
        </div>
      </motion.div>
    </motion.div>,
    document.body,
  )
}
