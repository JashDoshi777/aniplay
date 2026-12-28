import { useEffect, useState } from 'react'
import { cloudEnabled, firebase, useAccount } from './cloud'

/** undefined while checking. The database rules enforce this; the page only reflects it. */
export function useIsAdmin(): boolean | undefined {
  const { user, ready } = useAccount()
  const [admin, setAdmin] = useState<{ uid: string; value: boolean }>()
  useEffect(() => {
    if (!cloudEnabled || !user) return
    let live = true
    firebase.then(({ db, store }) => db.getDoc(db.doc(store, 'admins', user.uid))).then(
      (snap) => live && setAdmin({ uid: user.uid, value: snap.exists() }),
      () => live && setAdmin({ uid: user.uid, value: false }),
    )
    return () => void (live = false)
  }, [user?.uid])
  if (!cloudEnabled || (ready && !user)) return false
  return user && admin?.uid === user.uid ? admin.value : undefined
}
