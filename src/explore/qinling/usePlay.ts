import {useEffect, useRef, useState} from 'react'

/** Explicit playback only. A scroll into another scene, background tab, or
 * manual scrub leaves the experiment at its last shared sample. */
export function usePlay(visible: boolean, value: number, last: number, interval: number, change: (n: number) => void) {
  const [playing, setPlaying] = useState(false)
  const position = useRef(value)
  const advance = useRef(change)
  useEffect(() => { position.current = value; advance.current = change }, [value, change])
  useEffect(() => {
    if (!playing) return
    if (!visible) { setPlaying(false); return }
    const stop = () => setPlaying(false)
    const timer = window.setInterval(() => {
      const next = Math.min(last, position.current + 1)
      position.current = next
      advance.current(next)
      if (next === last) stop()
    }, interval)
    document.addEventListener('visibilitychange', stop)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', stop)
    }
  }, [playing, visible, interval, last])
  function toggle() {
    if (!playing && (value === last || !visible)) change(value===last?0:value)
    setPlaying(!playing)
  }
  function scrub(n: number) {
    setPlaying(false)
    change(n)
  }
  return {playing, toggle, scrub}
}
