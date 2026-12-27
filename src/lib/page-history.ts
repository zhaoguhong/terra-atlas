// Keep navigation immediate. A drag, search or map animation can otherwise
// exhaust WebKit's history write allowance and unmount the entire reader.
type State = History['state']
type Pending = {original: State; href: string; state: State; url?: string}
const recent: number[] = []
const interrupted = new Map<string, Pending>()
const resumeKey = 'terra-atlas-pending-page-v1'
let pending: Pending | undefined
let timer: ReturnType<typeof setTimeout> | undefined
let failures = 0

function active() {
  return pending && pending.original === history.state && pending.href === location.href ? pending : undefined
}

function discard() {
  clearTimeout(timer)
  timer = undefined
  pending = undefined
}

function write(method: 'replaceState' | 'pushState', state: State, url?: string) {
  try {
    // A URL change may have waited for the browser to accept writes. Its
    // latest snapshot still refers to the previously visible address.
    const next = url !== undefined && state?.terraAtlasUrl === location.href
      ? {...state, terraAtlasUrl: new URL(url, location.href).href} : state
    history[method](next, '', url)
    failures = 0
    return true
  } catch (error) {
    // A browser can refuse even an occasional write, e.g. after a burst
    // from another part of the page. Don't mask bad data or unrelated errors.
    if (!(error instanceof DOMException && error.name === 'SecurityError')) throw error
    failures++
    return false
  }
}

function flush() {
  const entry = active()
  discard()
  if (!entry) return
  if (write('replaceState', entry.state, entry.url)) {
    const now = performance.now()
    recent.push(now)
    if (recent.length > 5) recent.shift()
  } else {
    pending = entry
    if (failures <= 7) timer = setTimeout(flush, Math.min(8000, 250 * 2 ** (failures - 1)))
  }
}

function replace(state: State, url?: string, continuous = false) {
  const previous = active()
  if (!previous) failures = 0
  pending = {original: history.state, href: location.href, state, url: url ?? previous?.url}
  // Don't restart backoff or spend another retry for each keystroke.
  if (previous && failures && timer) return
  if (failures > 7) failures = 0
  // Allow isolated changes synchronously. During continuous input only
  // the most recent state is retained, with room for explicit navigations.
  const wait = continuous && recent.length === 5 ? recent[0] + 1000 - performance.now() : 0
  if (wait > 0) timer ??= setTimeout(flush, wait)
  else flush()
}

export const pageHistory = {
  get state(): State {return active()?.state ?? history.state},
  get pathname() {
    const url = active()?.url
    return url === undefined ? location.pathname : new URL(url, location.href).pathname
  },
  remember(state: State, url?: string) {replace(state, url, true)},
  replace(state: State, url?: string) {replace(state, url)},
  push(state: State) {
    if (!failures || !active()) flush()
    // Never retry a push later. It could add an entry after the user went back.
    if (active() || !write('pushState', state)) replace(state)
  },
}

if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => {
    // A same-document traversal can arrive before the last drag is saved.
    // Keep it for forward navigation, never write it over the destination.
    const id = pending?.original?.terraAtlasEntryId
    if (pending && typeof id === 'string' && !active()) {
      interrupted.set(id, pending)
      if (interrupted.size > 12) interrupted.delete(interrupted.keys().next().value!)
    }
    discard()
    const current = history.state?.terraAtlasEntryId
    const saved = interrupted.get(current)
    interrupted.delete(current)
    if (saved?.href === location.href) replace(saved.state, saved.url)
  })

  window.addEventListener('pagehide', () => {
    const entry = active()
    if (!entry) return
    // Some browsers take the reload snapshot before dispatching pagehide.
    // Limit recovery to this tab's exact URL and existing history entry.
    if (entry.original?.terraAtlasEntryId && entry.state?.terraAtlasUrl === location.href) {
      try {
        // Standalone experiments keep their current controls in the fragment.
        // Recover a delayed hash only within the exact same document.
        const target = entry.url === undefined ? null : new URL(entry.url, location.href)
        const hash = target && target.origin === location.origin && target.pathname === location.pathname &&
          target.search === location.search ? target.hash : undefined
        sessionStorage.setItem(resumeKey, JSON.stringify({id: entry.original.terraAtlasEntryId, state: entry.state, hash}))
      } catch { /* The native entry is still usable without session storage. */ }
    }
    flush()
  })

  try {
    const saved = sessionStorage.getItem(resumeKey)
    if (saved) {
      sessionStorage.removeItem(resumeKey)
      const {id, state, hash} = JSON.parse(saved)
      // WebKit can drop history.state on a reload after the URL changed
      // during pagehide. Recover only a matching fragment in this tab. A
      // fresh navigation (including pasting a link) still starts at its URL.
      const sameEntry = id === history.state?.terraAtlasEntryId ||
        (history.state === null && typeof hash === 'string' && id === state?.terraAtlasEntryId)
      if (id && sameEntry && state?.terraAtlasUrl === location.href &&
        (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming)?.type === 'reload') {
        const url = new URL(location.href)
        if (typeof hash === 'string') url.hash = hash
        replace(state, url.href)
      }
    }
  } catch { /* Storage is optional and may contain an interrupted write. */ }
}
