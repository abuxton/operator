import { useMemo, useState } from 'react'
import { formatTokens, formatUSD } from '../../../core/format'
import { byDay, byModel, byProject, inRange, lastDays, outsideRange, tokensIn, usageTotals, type Measure, type Range, type Share } from '../../../core/stats'
import { ScreenHeader } from '../../ascii/Ascii'
import type { StreamTarget } from '../../rain/engine'
import { goToSection, sectionTargets, useStreamTargets } from '../../rain/targets'
import { useSettings } from '../../shell/settings-context'
import { AgentFilters } from '../AgentFilters'
import { Bars, BARS_SHOWN } from '../Bars'
import { Choice } from '../Choice'
import counts from '../Counts.module.css'
import { NoSessions } from '../NoSessions'
import screen from '../Screen.module.css'
import sessionStyles from '../Sessions/Sessions.module.css'
import { useCounted } from '../useCounted'
import { DayChart } from './DayChart'

const RANGES = [['1', '1D'], ['7', '1W'], ['30', '1M'], ['all', 'ALL']] as const
type Span = (typeof RANGES)[number][0]
const MEASURES = [['output', 'OUTPUT'], ['input', 'INPUT']] as const
const EMPTY_TARGETS = sectionTargets({ none: 'No tokens' })

const projectId = ({ id }: Share) => `project-${id}`
const modelId = ({ id }: Share) => `model-${id}`
const agentId = ({ id }: Share) => `agent-${id}`

const targetsFor = (shares: Share[], idOf: (share: Share) => string, kind: string): StreamTarget[] =>
  shares.slice(0, BARS_SHOWN).filter(({ tokens }) => tokens > 0).map((share) => ({
    id: idOf(share),
    label: `${kind} ${share.name}`,
    weight: Math.max(0.2, share.tokens / shares[0].tokens),
    speed: 0.5,
    activate: () => goToSection(idOf(share)),
  }))

export default function Tokens() {
  const { ready, plugins, agents, any, counted, filter, setFilter, today } = useCounted()
  const { settings: { showCost, agentOrder } } = useSettings()
  const [span, setSpan] = useState<Span>('30')
  const [measure, setMeasure] = useState<Measure>('output')

  const sums = useMemo(() => {
    const range: Range = span === 'all' ? { from: null, to: today } : lastDays(Number(span), today)
    const sessions = inRange(counted, range)
    const days = byDay(sessions, range, measure)
    const used = new Set(days.flatMap(({ perAgent }) => Object.keys(perAgent)))
    return {
      sessions, days,
      tokens: tokensIn(sessions, range),
      withTokens: sessions.filter(({ daily, usage }) => daily?.length || usage).length,
      outside: outsideRange(sessions, range, measure),
      totals: usageTotals(sessions),
      agentIds: [...agentOrder.filter((id) => used.has(id)), ...[...used].filter((id) => !agentOrder.includes(id)).sort()],
      projects: byProject(sessions, range, measure).filter(({ tokens }) => tokens > 0),
      models: byModel(sessions, measure).filter(({ tokens }) => tokens > 0),
    }
  }, [counted, span, measure, today, agentOrder])
  const { sessions, days, tokens, withTokens, outside, totals, agentIds, projects, models } = sums

  const targets = useMemo(() => {
    const found = [...targetsFor(projects, projectId, 'Project'), ...targetsFor(models, modelId, 'Model')]
    return found.length ? found : EMPTY_TARGETS
  }, [projects, models])
  useStreamTargets(targets, { ready })

  /** Says how much of it a figure covers, when that isn't everything. */
  const from = (count: number) => (count < sessions.length ? `from ${count} of ${sessions.length} sessions` : '')
  const noDay = (count: number) => (count ? `${formatTokens(count)} of it has no day` : '')
  const tiles: [string, string, string[]][] = [
    ['Output', formatTokens(tokens.output), ['written by the models', noDay(tokens.undated.output), from(withTokens)]],
    ['Input', formatTokens(tokens.input), ['sent to them, cache included', noDay(tokens.undated.input), from(withTokens)]],
    ['Input from cache', totals.cacheReadShare === null ? 'unknown' : `${Math.round(totals.cacheReadShare * 100)}%`, ['over whole sessions', from(totals.withUsage)]],
    ...(showCost ? [['Cost', totals.costUSD === null ? 'unknown' : formatUSD(totals.costUSD),
      totals.costUSD === null ? ['no session here reported one'] : ['over whole sessions', from(totals.withCost)]] as [string, string, string[]]] : []),
  ]
  const day = days.length === 1 ? days[0] : undefined

  return (
    <div className={screen.screen}>
      <ScreenHeader label="TOKENS" solid="coin">What your agents use, by day, project and model.</ScreenHeader>
      {!ready && <p className={screen.dim}>Counting tokens…</p>}
      {ready && !any && <NoSessions plugins={plugins} />}
      {ready && any && (
        <>
          <div className={sessionStyles.filters} role="group" aria-label="What to count">
            <Choice<Span> label="Range" options={RANGES} value={span} onChange={setSpan} />
            <Choice<Measure> label="Tokens" options={MEASURES} value={measure} onChange={setMeasure} />
            <AgentFilters filter={filter} plugins={plugins} onChange={setFilter} />
          </div>

          <dl className={counts.tiles}>
            {tiles.map(([name, value, notes]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd><b>{value}</b>{notes.filter(Boolean).map((note) => <span key={note}>{note}</span>)}</dd>
              </div>
            ))}
          </dl>
          {tokens.rough > 0 && <p className={counts.note}>~{formatTokens(tokens.rough)} more, input and output together, is an estimate. Those agents don't count exactly.</p>}

          {agentIds.length === 0 ? (
            <section id="none" className={sessionStyles.empty}>
              <h2>No tokens here</h2>
              <p>{sessions.length ? `The agents recorded no tokens per day for ${sessions.length === 1 ? 'this session' : 'these sessions'}.` : 'No session was active in this range.'}</p>
              {(filter.agent || filter.platform) && (
                <button className={sessionStyles.button} onClick={() => setFilter({ agent: '', platform: '' })}>CLEAR FILTERS</button>
              )}
            </section>
          ) : (
            <section id="days">
              <h2>{day ? 'By agent' : 'By day'}</h2>
              {day ? (
                // One day is no chart.
                <Bars showCost={false} idOf={agentId} colorOf={({ id }) => agents.get(id)?.color} shares={agentIds.map((id) => ({
                  id, name: agents.get(id)?.name ?? id, tokens: day.perAgent[id], rough: day.estimated.includes(id), costUSD: null, sessions: 0,
                }))} />
              ) : <DayChart days={days} agentIds={agentIds} agents={agents} />}
              {tokens.undated[measure] > 0 && (
                <p className={counts.note}>
                  {formatTokens(tokens.undated[measure])} more isn't {day ? 'here' : 'in the chart'}, because it has no day. The agents count it, but their session files don't show when it was used.
                </p>
              )}
            </section>
          )}

          <div className={counts.pair}>
            {projects.length > 0 && (
              <section id="projects">
                <h2>By project</h2>
                <p className={counts.note}>Tokens in this range.{showCost && projects.some(({ costUSD }) => costUSD !== null) && ' Costs are for whole sessions.'}</p>
                <Bars shares={projects} idOf={projectId} showCost={showCost} />
              </section>
            )}
            {models.length > 0 && (
              <section id="models">
                <h2>By model</h2>
                <p className={counts.note}>Whole sessions active in this range{from(totals.withUsage) && `, ${from(totals.withUsage)}`}.{outside > 0 && ` ${formatTokens(outside)} of it is from other days or has no day.`}</p>
                <Bars shares={models} idOf={modelId} showCost={showCost} />
              </section>
            )}
          </div>
          <p className={counts.note}>Only what the agents write down is counted.</p>
        </>
      )}
    </div>
  )
}
