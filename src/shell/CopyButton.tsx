import { useEffect, useState } from 'react'

const SHOW_FOR_MS = 1500
const LABELS = { ready: 'COPY', copied: 'COPIED', failed: "COULDN'T COPY" }

/** Copies some text, and says whether it did. */
export function CopyButton({ text, className, describedBy }: { text: string; className?: string; describedBy?: string }) {
  const [state, setState] = useState<keyof typeof LABELS>('ready')
  useEffect(() => {
    if (state === 'ready') return
    const timer = setTimeout(() => setState('ready'), SHOW_FOR_MS)
    return () => clearTimeout(timer)
  }, [state])
  const copy = () => navigator.clipboard.writeText(text).then(() => setState('copied'), () => setState('failed'))
  return <button className={className} aria-describedby={describedBy} onClick={() => void copy()}><span aria-live="polite">{LABELS[state]}</span></button>
}
