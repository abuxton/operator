import type { ReactNode } from 'react'
import styles from './ExternalLink.module.css'

/** A link that opens in the browser. Where it goes shows at the bottom of the window while it is pointed at or has the focus. */
export function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} className={styles.link} aria-description={href} onClick={(event) => {
      event.preventDefault()
      window.operator.app.openExternal(href).catch(console.error)
    }}>
      {children}
      <span className={styles.address} aria-hidden="true">{href}</span>
    </a>
  )
}
