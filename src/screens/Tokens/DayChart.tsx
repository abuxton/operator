import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis, ResponsiveContainer, type TooltipContentProps } from 'recharts'
import { formatDay, formatShortDay, formatTokens } from '../../../core/format'
import type { DayTokens } from '../../../core/stats'
import type { AgentLook } from '../../shell/usePlugins'
import { useLook } from '../../theme/look'
import styles from './Tokens.module.css'

interface Props {
  days: DayTokens[]
  /** In stacking order. */
  agentIds: string[]
  agents: Map<string, AgentLook>
}

const TICK = { fill: 'var(--op-text-dim)', style: { fontSize: 'calc(12px * var(--op-text-scale))' } }
/** With more days than this the bars are too thin for a gap between an agent and the next. */
const MAX_WITH_GAPS = 62

const amount = ({ perAgent, estimated }: DayTokens, id: string) => `${estimated.includes(id) ? '~' : ''}${formatTokens(perAgent[id] ?? 0)}`
const sum = (day: DayTokens) =>
  `${day.estimated.length ? '~' : ''}${formatTokens(Object.values(day.perAgent).reduce((total, tokens) => total + tokens, 0))}`

/** Tokens per day, stacked by agent. The colours are the agents' own, so they follow the palette. */
export function DayChart({ days, agentIds, agents }: Props) {
  const { accessible } = useLook()
  const nameOf = (id: string) => agents.get(id)?.name ?? id
  const swatch = (id: string) => <i className={styles.swatch} style={{ background: agents.get(id)?.color }} aria-hidden="true" />

  const readout = ({ active, payload }: TooltipContentProps) => {
    const day = payload?.[0]?.payload as DayTokens | undefined
    if (!active || !day) return null
    return (
      <div className={styles.tooltip} role="status">
        <p>{formatDay(day.date)}</p>
        {agentIds.filter((id) => day.perAgent[id]).map((id) => <p key={id}>{swatch(id)} <b>{amount(day, id)}</b> {nameOf(id)}</p>)}
        {!Object.keys(day.perAgent).length && <p>Nothing</p>}
      </div>
    )
  }

  return (
    <>
      {agentIds.length > 1 && <ul className={styles.legend} aria-label="Agents">{agentIds.map((id) => <li key={id}>{swatch(id)} {nameOf(id)}</li>)}</ul>}
      <div className={styles.chart} data-chart>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={days} aria-label="Tokens per day, stacked by agent. Left and right go from day to day, and the table below has every figure." margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--op-border)" />
            <XAxis dataKey="date" tickFormatter={formatShortDay} tick={TICK} tickLine={false} stroke="var(--op-border)" minTickGap={28} />
            <YAxis width="auto" tickFormatter={formatTokens} tick={TICK} tickLine={false} axisLine={false} />
            <Tooltip content={readout} cursor={{ fill: 'var(--op-panel-hover)' }} isAnimationActive={false} />
            {agentIds.map((id) => (
              <Bar key={id} name={nameOf(id)} dataKey={({ perAgent }: DayTokens) => perAgent[id] ?? 0} stackId="agents" maxBarSize={24}
                fill={agents.get(id)?.color} stroke="var(--op-bg)" strokeWidth={days.length > MAX_WITH_GAPS ? 0 : 2} isAnimationActive={false} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <details key={String(accessible)} className={styles.details} open={accessible}>
        <summary>SHOW AS A TABLE</summary>
        <div className={styles.scroll}>
          <table>
            <thead><tr><th scope="col">Day</th>{agentIds.map((id) => <th key={id} scope="col">{nameOf(id)}</th>)}<th scope="col">All</th></tr></thead>
            <tbody>
              {days.filter(({ perAgent }) => Object.keys(perAgent).length).reverse().map((day) => (
                <tr key={day.date}>
                  <th scope="row">{formatDay(day.date)}</th>
                  {agentIds.map((id) => <td key={id}>{amount(day, id)}</td>)}
                  <td>{sum(day)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  )
}
