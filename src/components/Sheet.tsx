import { useEffect, type PointerEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { motion, useDragControls, useReducedMotion } from 'motion/react'
import { X } from 'lucide-react'
import { useCloseRequest } from '../lib/back'

/** On phones it rises from the bottom and can be swiped down by its top edge; on wider screens it is a dialog. */
export default function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useCloseRequest(onClose)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => { removeEventListener('keydown', onKey); document.body.style.overflow = '' }
  }, [])
  const drag = useDragControls()
  const still = useReducedMotion()
  const phone = matchMedia('(max-width: 760px)').matches
  const away = still ? { opacity: 0 } : phone ? { y: '100%' } : { y: 30, scale: 0.97, opacity: 0 }
  const grab = (e: PointerEvent) => { if (phone && !(e.target as Element).closest('button')) drag.start(e) }
  return createPortal(
    <motion.div className="scrim sheet-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={onClose}>
      <motion.div className="spotlight glass sheet" role="dialog" aria-modal="true" aria-label={title} onMouseDown={(e) => e.stopPropagation()}
        initial={away} animate={{ y: 0, scale: 1, opacity: 1 }} exit={away} transition={{ type: 'spring', damping: 34, stiffness: 380 }}
        drag={phone ? 'y' : false} dragControls={drag} dragListener={false} dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 1 }}
        onDragEnd={(_, info) => { if (info.offset.y > 110 || info.velocity.y > 600) onClose() }}>
        <div className="sheet-grab" onPointerDown={grab}>
          <i aria-hidden="true" />
          <div className="sheet-head"><h2>{title}</h2><button className="icon-btn" onClick={onClose} aria-label="Close"><X size={18} /></button></div>
        </div>
        <div className="sheet-body">{children}</div>
      </motion.div>
    </motion.div>,
    document.body,
  )
}
