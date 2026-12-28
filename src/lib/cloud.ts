import { useSyncExternalStore } from 'react'
import { emptyProfile, history, marks, myList, profile, removed, watched } from './store'
import { merge, type UserData } from './merge'

const env = import.meta.env
const config = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  appId: env.VITE_FIREBASE_APP_ID,
}
/** Without keys in .env.local the app works as before, with everything kept in the browser. */
export const cloudEnabled = Object.values(config).every(Boolean)

export interface User { uid: string; name: string; email: string; photo: string | null }
let state: { user: User | null; error: string; ready: boolean } = { user: null, error: '', ready: !cloudEnabled }
const listeners = new Set<() => void>()
const emit = (next: Partial<typeof state>) => { state = { ...state, ...next }; listeners.forEach((l) => l()) }
export const useAccount = () => useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), () => state)

const OWNER = 'aniplay:owner'
const local = (): UserData => ({ history: history.get(), watched: watched.get(), list: myList.get(), removed: removed.get(), profile: profile.get(), marks: marks.get() })
const apply = (d: UserData) => { history.set(d.history); watched.set(d.watched); myList.set(d.list); removed.set(d.removed); profile.set(d.profile); marks.set(d.marks) }
const empty: UserData = { history: {}, watched: {}, list: [], removed: {}, profile: emptyProfile, marks: {} }
const wipe = () => {
  apply(empty)
  localStorage.removeItem('aniplay:recent-searches')
}
const STASH = 'aniplay:unsynced:'
/** Keeps another account's copy until they sign in again, in case it never reached the cloud. */
const stash = (uid: string) => { try { localStorage.setItem(STASH + uid, JSON.stringify(local())) } catch { /* storage full */ } }
function restore(uid: string) {
  try {
    const raw = localStorage.getItem(STASH + uid)
    if (!raw) return
    apply(merge(local(), { ...empty, ...JSON.parse(raw) }))
    localStorage.removeItem(STASH + uid)
  } catch { /* unreadable: ignore */ }
}
// Firestore indexes every key of a map and caps a document at 40,000 index entries, which a
// long episode history would pass. Those maps are stored as one text field each.
const PACKED = ['watched', 'marks'] as const
const toCloud = (d: UserData) => ({ ...d, watched: JSON.stringify(d.watched), marks: JSON.stringify(d.marks) })
function fromCloud(raw: unknown): UserData {
  const d = { ...empty, ...(raw as Record<string, unknown> | undefined) } as Record<string, unknown>
  for (const key of PACKED) if (typeof d[key] === 'string') d[key] = JSON.parse(d[key] as string)
  return d as unknown as UserData
}
// Key order differs between Firestore and localStorage, so compare a sorted form.
const stable = (v: unknown) =>
  JSON.stringify(v, (_, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort()) : x))

// The admin page talks to Firestore directly; it shares the app started here.
let started: (value: { db: typeof import('firebase/firestore'); store: import('firebase/firestore').Firestore }) => void
export const firebase = new Promise<Parameters<typeof started>[0]>((resolve) => { started = resolve })

let actions: { signIn: () => Promise<void>; signOut: () => Promise<void> } | undefined
export const signIn = () => actions?.signIn()
export const signOut = () => actions?.signOut()
export const clearError = () => { if (state.error) emit({ error: '' }) }

export async function startCloud() {
  if (!cloudEnabled) return
  const [{ initializeApp }, auth, db] = await Promise.all([import('firebase/app'), import('firebase/auth'), import('firebase/firestore')])
  const app = initializeApp(config)
  const session = auth.getAuth(app)
  const store = db.getFirestore(app)
  started({ db, store })

  let stop: (() => void) | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let applying = false
  let synced = ''

  /** Read, merge and write in one transaction so two devices can't overwrite each other. */
  const push = async (uid: string) => {
    clearTimeout(timer)
    timer = undefined
    if (stable(local()) === synced) return
    const ref = db.doc(store, 'users', uid)
    try {
      const result = await db.runTransaction(store, async (tx) => {
        const snap = await tx.get(ref)
        const next = merge(local(), fromCloud(snap.data()))
        tx.set(ref, toCloud(next))
        return next
      })
      if (session.currentUser?.uid !== uid) return
      synced = stable(result)
      applying = true
      apply(merge(local(), result)) // keeps anything that changed while saving
      applying = false
      emit({ error: '' })
    } catch {
      emit({ error: "Couldn't sync. Your changes are saved on this device." })
    }
  }
  // Playback saves every few seconds; batch them to stay well inside the free quota.
  const schedule = (uid: string) => { timer ??= setTimeout(() => void push(uid), 20_000) }

  auth.onAuthStateChanged(session, (u) => {
    stop?.()
    stop = undefined
    clearTimeout(timer)
    timer = undefined
    synced = ''
    if (!u) return emit({ user: null, ready: true })
    // Never mix one person's history into another's account on a shared computer.
    const owner = localStorage.getItem(OWNER)
    if (owner && owner !== u.uid) {
      stash(owner)
      wipe()
    }
    restore(u.uid)
    localStorage.setItem(OWNER, u.uid)
    emit({ user: { uid: u.uid, name: u.displayName ?? 'You', email: u.email ?? '', photo: u.photoURL }, error: '', ready: true })

    const offStores = [history, watched, myList, removed, profile, marks].map((s) => s.subscribe(() => { if (!applying) schedule(u.uid) }))
    const offRemote = db.onSnapshot(
      db.doc(store, 'users', u.uid),
      (snap) => {
        const remote = fromCloud(snap.data())
        const next = merge(local(), remote)
        synced = stable(remote)
        applying = true
        apply(next)
        applying = false
        if (stable(next) !== synced) schedule(u.uid)
      },
      () => emit({ error: "Couldn't load your saved data. Check the Firestore rules." }),
    )
    const onHide = () => { if (document.visibilityState === 'hidden') void push(u.uid) }
    document.addEventListener('visibilitychange', onHide)
    const onOnline = () => void push(u.uid) // send whatever was watched while offline
    addEventListener('online', onOnline)
    stop = () => {
      removeEventListener('online', onOnline)
      offStores.forEach((off) => off())
      offRemote()
      document.removeEventListener('visibilitychange', onHide)
    }
  })

  actions = {
    signIn: async () => {
      try {
        await auth.signInWithPopup(session, new auth.GoogleAuthProvider())
      } catch (e) {
        const code = (e as { code?: string }).code
        if (code === 'auth/popup-blocked') emit({ error: 'Your browser blocked the sign-in window. Allow pop-ups for this site, pause any ad blocker, then try again.' })
        else if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') emit({ error: `Sign-in failed (${code}).` })
      }
    },
    signOut: async () => {
      const uid = session.currentUser?.uid
      if (uid) await push(uid)
      // Keep the local copy if it couldn't be saved, so nothing is lost.
      const saved = stable(local()) === synced
      await auth.signOut(session)
      if (saved) { wipe(); localStorage.removeItem(OWNER) }
    },
  }
  emit({})
}
