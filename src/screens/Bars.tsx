import { Meter } from '../ascii/Ascii'
import { formatTokens, formatUSD } from '../../core/format'
import type { Share } from '../../core/stats'
import styles from './Counts.module.css'
import { Folded } from './Sessions/detail/Folded'

const WIDTH = 40
/** How many there are before the rest is asked for. */
export const BARS_SHOWN = 10

/** One bar per project, model or agent, against the largest. */
export function Bars({ shares, idOf, showCost, colorOf }: {
  shares: Share[]
  /** The element's id, so that a stream can lead to it. */
  idOf(share: Share): string
  showCost: boolean
  colorOf?(share: Share): string | undefined
}) {
  // A column with nothing in it would only be noise.
  const costs = showCost && shares.some(({ costUSD }) => costUSD !== null)
  const most = Math.max(...shares.map(({ tokens }) => tokens))
  return (
    <div className={styles.bars}>
      <Folded items={shares} limit={BARS_SHOWN}>
        {(share) => (
          <li key={share.id} id={idOf(share)}>
            <span className={styles.name} title={share.id || undefined}>{share.name}</span>
            <i className={styles.bar} style={{ color: colorOf?.(share) }}><Meter value={share.tokens / most} width={WIDTH} /></i>
            <span className={styles.tokens}>{share.rough && '~'}{formatTokens(share.tokens)}</span>
            {costs && <span className={styles.cost}>{share.costUSD === null ? 'unknown' : formatUSD(share.costUSD)}</span>}
          </li>
        )}
      </Folded>
    </div>
  )
}
