import { useSyncExternalStore } from "react"

/* Path routing: each screen has its own URL (/sell, /products …).
   The server must answer every path with index.html. Vite's dev and preview
   servers already do; for hosting, see the README.

   The single-file build (`npm run build:single`) keeps hash URLs (#sell),
   because a file opened straight from disk has no server to answer /sell. */
const HASH = import.meta.env.MODE === "single"
const BASE = import.meta.env.BASE_URL.replace(/\/?$/, "/") // always ends with "/"
const NAV = "carveau:navigate"

function current() {
  if (HASH) return location.hash.slice(1)
  const p = location.pathname
  return (p.startsWith(BASE) ? p.slice(BASE.length) : p.replace(/^\//, "")).replace(/\/$/, "")
}

const subscribe = (l: () => void) => {
  window.addEventListener("popstate", l)
  window.addEventListener("hashchange", l)
  window.addEventListener(NAV, l)
  return () => {
    window.removeEventListener("popstate", l)
    window.removeEventListener("hashchange", l)
    window.removeEventListener(NAV, l)
  }
}

/** the current screen key, e.g. "sell" ("" on the sign-in page) */
export const useView = () => useSyncExternalStore(subscribe, current)

/** the URL for a screen, for use in <a href> */
export const href = (view: string) => (HASH ? "#" + view : BASE + view)

/** go to a screen; `replace` swaps the current history entry instead of adding one */
export function go(view: string, replace = false) {
  if (view === current()) return
  const url = href(view) || location.pathname
  if (replace) history.replaceState(null, "", url)
  else history.pushState(null, "", url)
  window.dispatchEvent(new Event(NAV))
}

if (!HASH) {
  // old bookmarks such as /#sell move to /sell
  const old = location.hash.slice(1)
  if (old && /^[a-z]+$/.test(old) && !current()) history.replaceState(null, "", BASE + old)

  // plain <a href="/sell"> links change screen without reloading the page
  document.addEventListener("click", (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    const a = (e.target as Element | null)?.closest?.("a")
    if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return
    const url = new URL(a.href, location.href)
    if (url.origin !== location.origin || !url.pathname.startsWith(BASE) || url.hash) return
    e.preventDefault()
    go(url.pathname.slice(BASE.length).replace(/\/$/, ""))
  })
}
