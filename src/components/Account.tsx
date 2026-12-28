import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { LogOut, UserRound } from 'lucide-react'
import { clearError, cloudEnabled, signIn, signOut, useAccount } from '../lib/cloud'
import { profile } from '../lib/store'
import { useSite } from '../lib/site'

export default function Account() {
  const { user, error } = useAccount()
  const [open, setOpen] = useState(false)
  const me = profile.use()
  const box = useRef<HTMLDivElement>(null)
  // Touch screens have no "mouse leave", so also close on an outside tap or Escape.
  useEffect(() => {
    if (!open && !error) return
    const close = () => { setOpen(false); clearError() }
    const outside = (e: PointerEvent) => !box.current?.contains(e.target as Node) && close()
    const escape = (e: KeyboardEvent) => e.key === 'Escape' && close()
    addEventListener('pointerdown', outside)
    addEventListener('keydown', escape)
    return () => { removeEventListener('pointerdown', outside); removeEventListener('keydown', escape) }
  }, [open, error])
  const { features } = useSite()
  const name = me.name || user?.name
  // Signed out (or with sign-in off) the icon still leads to your settings.
  if (!user && !error) return <Link className="icon-btn glass" to="/profile" aria-label="Your profile and settings" title="Profile"><UserRound size={18} /></Link>
  const photo = me.avatar || user?.photo
  return (
    <div className="account" ref={box} onMouseLeave={() => setOpen(false)}>
      <motion.button whileTap={{ scale: 0.92 }} className="icon-btn glass" onClick={() => (user ? setOpen(!open) : cloudEnabled && features.signIn && signIn())}
        aria-label={user ? `Account: ${name}` : 'Sign in with Google'} title={user ? name : 'Sign in with Google'}>
        {user && photo ? <img src={photo} alt="" referrerPolicy="no-referrer" /> : <UserRound size={18} />}
      </motion.button>
      <AnimatePresence>
        {(open && user || error) && (
          <motion.div className="account-menu glass" initial={{ opacity: 0, y: -6, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, scale: 0.96 }}>
            {user && <><strong>{name}</strong><small>{user.email}</small></>}
            {error && <p>{error}</p>}
            {user && <Link className="btn primary" to="/profile" onClick={() => setOpen(false)}><UserRound size={16} /> Profile</Link>}
            {user && <button className="btn glass" onClick={() => { setOpen(false); void signOut() }}><LogOut size={16} /> Sign out</button>}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
