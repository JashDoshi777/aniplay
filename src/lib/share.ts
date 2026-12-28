import { showToast } from './toast'

/** The phone's share sheet where there is one; otherwise the link is copied. */
export async function share(title: string, url: string) {
  try {
    if (navigator.share) return await navigator.share({ title, url })
    await navigator.clipboard.writeText(url)
    showToast('Link copied')
  } catch (error) {
    if ((error as Error).name !== 'AbortError') showToast('Couldn’t share that link.')
  }
}
