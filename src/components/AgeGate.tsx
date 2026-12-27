import { motion } from 'motion/react'
import { useNavigate } from 'react-router-dom'

export default function AgeGate({ onContinue }: { onContinue: () => void }) {
  const navigate = useNavigate()
  const leave = () => navigate('/', { replace: true })
  return (
    <motion.div className="scrim age-scrim" role="presentation" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div className="age-card glass" role="dialog" aria-modal="true" aria-labelledby="age-title" aria-describedby="age-copy"
        initial={{ opacity: 0, y: 14, scale: .97 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 360, damping: 30 }}>
        <span className="age-mark">18+</span>
        <h2 id="age-title">Adults only</h2>
        <p id="age-copy">This title is marked for adults and may contain explicit sexual content. Confirm that you are 18 or older to continue.</p>
        <div className="actions">
          <button className="btn primary" onClick={onContinue}>Yes, continue</button>
          <button className="btn glass" onClick={leave} autoFocus>No, go back</button>
        </div>
      </motion.div>
    </motion.div>
  )
}
