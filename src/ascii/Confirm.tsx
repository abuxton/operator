import { useId, useLayoutEffect, useRef } from 'react'
import { Solid } from './Ascii'
import styles from './Ascii.module.css'

interface Props {
  title: string
  children: React.ReactNode
  /** The button that does it, in words, such as DELETE. */
  action: string
  onConfirm(): void
  onCancel(): void
}

/** Asks before something that can't be undone. CANCEL has the focus, and Escape cancels. */
export function Confirm({ title, children, action, onConfirm, onCancel }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  // A layout effect, because closing gives the focus back only while the dialog is still on the page.
  useLayoutEffect(() => {
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [])

  return (
    <dialog ref={dialog} className={styles.confirm} aria-labelledby={titleId}
      onCancel={(event) => { event.preventDefault(); onCancel() }}>
      <h2 id={titleId}>{title}</h2>
      <Solid name="breaker" columns={38} rows={18} />
      <p>{children}</p>
      <div className={styles.choices}>
        <button autoFocus onClick={onCancel}>CANCEL</button>
        <button onClick={onConfirm}>{action}</button>
      </div>
    </dialog>
  )
}
