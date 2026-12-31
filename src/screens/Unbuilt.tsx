import { useMemo } from 'react'
import { ScreenHeader } from '../ascii/Ascii'
import type { SolidName } from '../ascii/solids'
import { sectionTargets, useStreamTargets } from '../rain/targets'
import styles from './Screen.module.css'

export function Unbuilt({ label, solid, coming }: { label: string; solid: SolidName; coming: string }) {
  useStreamTargets(useMemo(() => sectionTargets({ coming: label }), [label]))
  return (
    <div className={styles.screen}>
      <ScreenHeader label={label} solid={solid}>{coming}</ScreenHeader>
      <p id="coming" className={styles.dim}>Not built yet.</p>
    </div>
  )
}
