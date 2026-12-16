import type { Ref } from 'vue'

/**
 * Browser fullscreen for one element — the shell a page wants taken edge
 * to edge, past the sidebar and the browser's own chrome.
 *
 * Used by the boards meant to be left on a wall display (Live Map, Control
 * Board) and by the Dashboard.
 *
 * The flag follows `fullscreenchange` rather than only what toggle() did,
 * so Esc and F11 — which leave by a route this code never sees — still
 * leave it telling the truth.
 */
export function useFullscreen(target: Ref<HTMLElement | null>) {
  const isFullscreen = ref(false)

  function sync() {
    isFullscreen.value = !!document.fullscreenElement
  }

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen()
      } else {
        await target.value?.requestFullscreen()
      }
    } catch {
      // Blocked by the browser (no user gesture, or disallowed in an
      // iframe). Nothing to recover — the page is still perfectly usable
      // unmaximised.
    }
  }

  onMounted(() => document.addEventListener('fullscreenchange', sync))
  onBeforeUnmount(() => document.removeEventListener('fullscreenchange', sync))

  return { isFullscreen, toggleFullscreen }
}
