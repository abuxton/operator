import { useId, useState } from 'react'
import type { SettingField } from '../../../core/contract'
import type { Act } from './Plugins'
import styles from './Plugins.module.css'
import { Switch } from './Switch'

interface Props { platformId: string; field: SettingField; value?: string | boolean; act: Act }

/** One setting a plugin asked for. Saving it restarts the plugin. */
export function SettingInput({ platformId, field: { key, label, help, type }, value, act }: Props) {
  const { saveSettings, chooseFolder } = window.operator.plugins
  const text = typeof value === 'string' ? value : ''
  const [draft, setDraft] = useState(text)
  // It may have been changed in the config file, or by an earlier save. What is being typed stays.
  const [seen, setSeen] = useState(text)
  if (seen !== text) {
    setSeen(text)
    if (draft === seen) setDraft(text)
  }
  const id = useId()
  const save = (next: string | boolean) => act(saveSettings(platformId, { [key]: next }))

  return (
    <form className={styles.setting} onSubmit={(event) => { event.preventDefault(); save(draft) }}>
      <div>
        {type === 'text' ? <label htmlFor={id}>{label}</label> : <span>{label}</span>}
        {help && <p id={`${id}-help`} className={styles.facts}>{help}</p>}
      </div>
      {type === 'toggle' && <Switch label={label} on={value === true} onChange={save} />}
      {type === 'text' && (
        <div className={styles.controls}>
          <input id={id} value={draft} maxLength={1000} aria-describedby={help && `${id}-help`} onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== 'Escape' || draft === text) return
              // The first Escape takes back what was typed. The next one leaves the page.
              event.preventDefault()
              setDraft(text)
            }} />
          <button className={styles.action} disabled={draft === text}>SAVE</button>
        </div>
      )}
      {type === 'folder' && (
        <div className={styles.controls}>
          <span className={styles.path}>{text || 'Default'}</span>
          <button type="button" className={styles.action} aria-label={`Choose ${label}`} onClick={() => act(chooseFolder(platformId, key))}>CHOOSE</button>
          {text && <button type="button" className={styles.action} aria-label={`Clear ${label}`} onClick={() => save('')}>CLEAR</button>}
        </div>
      )}
    </form>
  )
}
