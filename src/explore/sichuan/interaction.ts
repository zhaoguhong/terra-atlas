import {useLayoutEffect, useRef, type KeyboardEvent, type MouseEvent} from 'react'

export function useCanvas(draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void) {
  const ref = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const canvas = ref.current!
    let previousWidth = -1, previousHeight = -1
    const paint = () => {
      const {width, height} = canvas.getBoundingClientRect()
      if (!width || !height || (width === previousWidth && height === previousHeight)) return
      previousWidth = width
      previousHeight = height
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      ctx.scale(canvas.width / width, canvas.height / height)
      draw(ctx, width, height)
    }
    paint()
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', paint)
      return () => window.removeEventListener('resize', paint)
    }
    const observer = new ResizeObserver(paint)
    observer.observe(canvas)
    return () => observer.disconnect()
  }, [draw])
  return ref
}

const directions: Record<string, [number, number]> = {
  ArrowLeft:[-1, 0], ArrowRight:[1, 0], ArrowUp:[0, -1], ArrowDown:[0, 1]
}
export function navigate(event: KeyboardEvent, shift: (dx: number, dy: number) => void) {
  const move = directions[event.key]
  if (!move) return
  event.preventDefault()
  const step = event.shiftKey ? 5 : 1
  shift(move[0] * step, move[1] * step)
}
export const point = (event: MouseEvent<HTMLElement>) => {
  const rect = event.currentTarget.getBoundingClientRect()
  return {x:(event.clientX - rect.x) / rect.width, y:(event.clientY - rect.y) / rect.height}
}

export const cssPercent = (fraction: number) => (fraction * 100) + '%'
