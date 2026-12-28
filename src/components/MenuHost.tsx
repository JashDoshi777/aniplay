import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { AnimatePresence } from 'motion/react'
import { closeMenu, useMenu } from '../lib/menu'
import Sheet from './Sheet'

export default function MenuHost() {
  const menu = useMenu()
  const { pathname } = useLocation()
  useEffect(() => closeMenu(), [pathname])
  return (
    <AnimatePresence>
      {menu && (
        <Sheet key={menu.id} title={menu.title} onClose={closeMenu}>
          <div className="sheet-rows">
            {menu.actions.map((a) => <button key={a.label} className="sheet-row" onClick={() => { closeMenu(); a.run() }}>{a.icon} {a.label}</button>)}
          </div>
        </Sheet>
      )}
    </AnimatePresence>
  )
}
