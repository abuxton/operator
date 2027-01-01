import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react'
import { fitCanvas } from './draw'
import { onFrame } from './loop'

type Draw = (ctx: CanvasRenderingContext2D, width: number, height: number, dtMs: number) => void

/** Draws on a canvas: every frame while `running`, otherwise only when something it depends on changes. With `keep`, each frame adds to the last. */
export function useRainCanvas(running: boolean, draw: Draw, { keep = false } = {}): RefObject<HTMLCanvasElement> {
  const canvas = useRef<HTMLCanvasElement>(null)
  const latest = useRef(draw)
  latest.current = draw

  const paint = (dtMs: number) => {
    if (!canvas.current) return
    const { ctx, width, height } = fitCanvas(canvas.current, keep)
    if (width && height) latest.current(ctx, width, height, dtMs)
  }
  const paintRef = useRef(paint)
  paintRef.current = paint

  // Before the browser shows anything, so what is underneath never flashes.
  useLayoutEffect(() => { if (!running) paint(0) })
  useLayoutEffect(() => { paintRef.current(0) }, [])

  useEffect(() => {
    if (running) return onFrame((dt) => paintRef.current(dt))
    const redraw = () => paintRef.current(0)
    const observer = new ResizeObserver(redraw)
    observer.observe(canvas.current!)
    // Also fires when the window moves to a display with another scale.
    window.addEventListener('resize', redraw)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', redraw)
    }
  }, [running])

  return canvas
}
