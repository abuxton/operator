import { Fragment, useMemo } from 'react'
import { showHidden } from '../../../core/hidden-text'
import type { SkillDetail } from '../../../core/skills'
import sessions from '../Sessions/Sessions.module.css'
import styles from './Skills.module.css'
import { count, lineId, LINES_AT_FIRST, UNREAD } from './words'

const sizeWords = (size: number) => (size < 1000 ? count(size, 'byte') : size < 1_000_000 ? `${Math.round(size / 1000)} KB` : `${(size / 1_000_000).toFixed(1)} MB`)

/** One file, as plain source with its line numbers. Nothing in it is ever rendered, and what wouldn't show is spelt out. */
export function Source({ file, index, open, whole, flagged, onToggle, onWhole }: {
  file: SkillDetail['files'][number]
  index: number
  open: boolean
  whole: boolean
  /** The lines with something worth reading. */
  flagged: Set<number>
  onToggle(): void
  onWhole(): void
}) {
  const lines = useMemo(() => (open && file.text !== null ? file.text.replace(/^\uFEFF/, '').split(/\r\n|\n|\r/) : []), [open, file.text])
  const shown = whole ? lines : lines.slice(0, LINES_AT_FIRST)
  return (
    <section className={styles.file}>
      <h4>
        <button aria-expanded={open} onClick={onToggle}><i aria-hidden="true">{open ? '▾' : '▸'}</i> {file.name} <span>{sizeWords(file.size)}</span></button>
      </h4>
      {open && file.text === null && <p className={styles.unread}>{UNREAD[file.unread ?? 'no-access']}</p>}
      {open && file.text !== null && (
        <>
          <ol className={styles.source} style={{ '--digits': String(lines.length).length } as React.CSSProperties} tabIndex={0} aria-label={`Source of ${file.name}`}>
            {shown.map((line, n) => (
              <li key={n} id={lineId(index, n + 1)} data-flagged={flagged.has(n + 1) || undefined} value={n + 1}>
                {showHidden(line).map((part, at) => (part.hidden ? <mark key={at}>{part.text}</mark> : <Fragment key={at}>{part.text}</Fragment>))}
              </li>
            ))}
          </ol>
          {shown.length < lines.length && <button className={sessions.button} onClick={onWhole}>SHOW ALL {lines.length} LINES</button>}
        </>
      )}
    </section>
  )
}
