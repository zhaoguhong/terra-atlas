// Leaving a scene pauses the tour at the last point the reader could see.
// Returning never starts movement without another press of the play button.
export function watchPlayback(stage: HTMLElement|null, pause: ()=>void) {
  const hide = () => { if (document.hidden) pause() }
  const observer = stage && typeof IntersectionObserver !== 'undefined'
    ? new IntersectionObserver(entries => {
      if (!entries[entries.length-1].isIntersecting) pause()
    }) : null
  if (stage) observer?.observe(stage)
  document.addEventListener('visibilitychange',hide)
  window.addEventListener('pagehide',pause)
  hide()
  return () => {
    observer?.disconnect()
    document.removeEventListener('visibilitychange',hide)
    window.removeEventListener('pagehide',pause)
  }
}
