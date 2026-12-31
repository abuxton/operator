import styles from './Shell.module.css'

/** Drags the window. macOS draws its own window buttons over the left end; elsewhere we draw them. */
export function TitleBar({ platform }: { platform: string }) {
  const { minimize, maximize, close } = window.operator.window
  return (
    <header className={styles.titlebar} data-platform={platform}>
      <span className={styles.name}>OPERATOR</span>
      {platform !== 'darwin' && (
        <div className={styles.controls}>
          <button aria-label="Minimize" onClick={() => minimize()}>_</button>
          <button aria-label="Maximize" onClick={() => maximize()}>□</button>
          <button aria-label="Close" onClick={() => close()}>×</button>
        </div>
      )}
    </header>
  )
}
