import { useContext, useMemo } from 'react'
import { RainStreams } from '../../rain/RainStreams'
import { useStreamTargets } from '../../rain/targets'
import { NavigationContext } from '../../shell/navigation-context'
import { SCREENS } from '../../shell/screens'
import { useSessions } from '../../shell/useSessions'
import styles from './Rain.module.css'

/** The home screen. Until it shows the sessions themselves, its streams lead to the other screens. */
export default function Rain() {
  const open = useContext(NavigationContext)
  const sessions = useSessions() ?? []
  const running = sessions.filter(({ status }) => status === 'running').length
  const targets = useMemo(() => SCREENS.filter(({ id }) => id !== 'rain').map(({ id, label }, index) => ({
    id, label, weight: 1 - index * 0.12, speed: 0.2 + ((index * 3) % 5) * 0.15, activate: () => open(id),
  })), [open])
  useStreamTargets(targets, { strip: false })

  return (
    <div className={styles.rain}>
      <header className={styles.title}><h1>RAIN</h1> <span>{sessions.length ? `${running} running · ${sessions.length} all` : 'No sessions yet'}</span></header>
      <RainStreams targets={targets} mode="live" />
      <p className={styles.note}>Your sessions are listed in SESSIONS, and will fall here too. Until then, each group of streams opens a screen.</p>
    </div>
  )
}
