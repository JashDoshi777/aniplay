import { useSyncExternalStore } from 'react'

export interface Toast { id: number; text: string; undo?: () => void }
let current: Toast | null = null
let next = 0
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

export const showToast = (text: string, undo?: () => void) => { current = { id: ++next, text, undo }; emit() }
export const hideToast = () => { if (current) { current = null; emit() } }
export const useToast = () => useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), () => current)
