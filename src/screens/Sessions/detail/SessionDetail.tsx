import { useEffect, useRef, type ReactNode } from 'react'
import type { SessionDetail as Detail, SessionUsage } from '../../../../core/contract'
import { contextShare, formatAgo, formatTokens, formatUSD } from '../../../../core/format'
import type { Session } from '../../../../core/merge'
import { bar } from '../../../ascii/text'
import { goToSection } from '../../../rain/targets'
import { useSettings } from '../../../shell/settings-context'
import type { AgentLook } from '../../../shell/usePlugins'
import { Sigil, Status, Tags } from '../SessionRow'
import styles from '../Sessions.module.css'
import { useMeta } from '../useMeta'
import { contextChart } from './context-chart'
import { Continue } from './Continue'
import { Files } from './Files'
import { Folded, LongText } from './Folded'
import { TagsAndNotes } from './TagsAndNotes'
import { Title } from './Title'
import { useArchive } from './useArchive'
import { useDetail } from './useDetail'
import { useFolderGone, useReveal } from './useReveal'

const CHART_WIDTH = 44
const MISSING = {
  pruned: 'The agent has deleted its record of how much context this session used.',
  'not-recorded': 'The agent did not record how much context this session used.',
}

interface Props {
  session: Session
  /** It is no longer in the list. */
  gone: boolean
  agent?: AgentLook
  now: number
  /** The part to go to, by element id. */
  anchor?: string
  onClose(): void
}

/** Everything known about one session. Each section has an id, so a stream can lead to it. */
export function SessionDetail({ session, gone, agent, now, anchor, onClose }: Props) {
  const version = `${session.updatedAt} ${gone} ${session.stale}`
  const loaded = useDetail(session.key, version)
  const folderGone = useFolderGone(session.key, version)
  const folder = useReveal(session.key)
  const { meta, error, change, type } = useMeta(session)
  const archive = useArchive(session)
  const detail = loaded?.detail
  const panel = useRef<HTMLElement>(null)
  // Focused, so that the keyboard and screen readers go on from here.
  useEffect(() => {
    panel.current?.focus({ preventScroll: true })
    panel.current?.scrollIntoView({ block: 'nearest' })
  }, [])
  // Some parts are only there once the detail is read. A subagent too far down its list has the list instead.
  const arrived = useRef(false)
  useEffect(() => {
    if (!anchor || arrived.current) return
    arrived.current = goToSection(anchor)
      || (Boolean(loaded) && anchor.startsWith('session-subagent-') && goToSection('session-subagents')) || Boolean(loaded)
  }, [anchor, loaded])

  const { displayTitle, cwd, repository, branch, models, agentVersion, createdAt, updatedAt, status, continueCommand, threads = [], toolsUsed } = session
  const uses = (kind: string) => threads.filter((thread) => thread.kind === kind)
  const [tools] = uses('tools')
  const facts: [string, string | undefined][] = [
    ['Folder', cwd && folderGone ? `${cwd} (no longer exists)` : cwd], ['Repository', repository], ['Branch', branch], ['Model', models.join(', ')],
    ['Version', agentVersion], ['Started', new Date(createdAt).toLocaleString()], ['Last active', formatAgo(updatedAt, now)],
  ]

  return (
    <aside ref={panel} tabIndex={-1} className={styles.detail} aria-label={displayTitle}>
      <div className={styles.detailTop}>
        <Sigil agent={agent} /> <Status status={status} />
        <Tags session={session} agent={agent} />
        <span className={styles.actions}>
          {!gone && <button className={styles.button} onClick={() => change({ pinned: !meta.pinned })}>{meta.pinned ? 'UNPIN' : 'PIN'}</button>}
          {!gone && <button className={styles.button} onClick={archive.toggle}>{session.archived ? 'UNARCHIVE' : 'ARCHIVE'}</button>}
          <button className={styles.button} onClick={onClose}>CLOSE</button>
        </span>
      </div>
      <Title shown={meta.title || displayTitle} mine={meta.title} original={session.title} fixed={gone} onRename={(title) => change({ title })} />
      {session.archived && !gone && (
        <p role="status">Archived: it's hidden from the list and from RAIN. Nothing changed in {agent?.name ?? 'its agent'}. It comes back by itself when you use it again.</p>
      )}
      {archive.problem && <p role="alert" className={styles.problem}>{archive.problem}</p>}
      {error && <p role="alert" className={styles.problem}>{error}</p>}
      {loaded?.error && <p role="alert" className={styles.problem}>ERROR: {loaded.error}</p>}
      {(gone || (session.can.detail && loaded && !loaded.error && !detail)) && <p role="status" className={styles.problem}>This session is no longer on disk.</p>}
      <dl>{facts.map(([name, value]) => value && <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
      {cwd && session.can.reveal && folderGone === false && <button className={styles.button} onClick={() => folder.show()}>SHOW IN FOLDER</button>}
      {folder.problem && <p role="alert" className={styles.problem}>{folder.problem}</p>}
      <TagsAndNotes meta={meta} folderTags={session.folderTags} fixed={gone} onTags={(tags) => change({ tags })} onNotes={type} />
      {continueCommand && folderGone !== undefined && <Continue command={continueCommand} running={status === 'running'} folderGone={folderGone} />}

      <Context session={session} detail={detail} />
      <Usage usage={session.usage} />

      {(toolsUsed.length > 0 || tools) && (
        <Section id="session-tools" title={tools?.count ? `Tools (${tools.count} calls)` : 'Tools'}>
          <p>{toolsUsed.join(', ')}</p>
        </Section>
      )}
      {uses('skill').length > 0 && (
        <Section id="session-skills" title="Skills">
          <ul>{uses('skill').map(({ id, label, count = 1 }) => <li key={id}>{label} <span className={styles.dim}>× {count}</span></li>)}</ul>
        </Section>
      )}

      {session.can.detail && !loaded && <p className={styles.dim}>Reading the session…</p>}
      {detail && <FromDetail detail={detail} session={session} />}
    </aside>
  )
}

const Section = ({ id, title, children }: { id: string; title: string; children: ReactNode }) =>
  <section id={id}><h3>{title}</h3>{children}</section>

function Context({ session, detail }: { session: Session; detail?: Detail | null }) {
  const { context, contextMissing } = session
  if (!context) return contextMissing ? <Section id="session-context" title="Context"><p>{MISSING[contextMissing]}</p></Section> : null
  const used = contextShare(context)
  const { tokenHistory = [], compactions = [] } = detail ?? {}
  const chart = contextChart(tokenHistory, compactions, context.window ?? context.peak, CHART_WIDTH)
  return (
    <Section id="session-context" title="Context">
      <p>
        {used && <><i aria-hidden="true" className={styles.meter}>{bar(used.share, 16)}</i> {used.text} at most: </>}
        {formatTokens(context.peak)}{context.window && ` of ${formatTokens(context.window)}`} tokens
      </p>
      {context.estimated && <p className={styles.dim}>~ means the size of the context window is a guess.</p>}
      {chart.line.length > 1 && (
        <div role="img" aria-label={`Context over time, compacted ${compactions.length} times`}>
          <pre className={styles.chart}>{chart.line}{compactions.length > 0 && `\n${chart.marks}`}</pre>
        </div>
      )}
      {compactions.length > 0 && <p className={styles.dim}>▲ The conversation was shortened to make room: {compactions.length}×</p>}
    </Section>
  )
}

function Usage({ usage }: { usage?: SessionUsage }) {
  const { settings: { showCost } } = useSettings()
  const total = (tokens: Pick<SessionUsage, 'inputTokens' | 'outputTokens' | 'cacheReadTokens' | 'cacheCreationTokens'>) =>
    tokens.inputTokens + tokens.outputTokens + tokens.cacheReadTokens + tokens.cacheCreationTokens
  if (!usage || !total(usage)) return null
  const cost = showCost && usage.byModel.some(({ costUSD }) => costUSD !== undefined)
  return (
    <Section id="session-usage" title={showCost && usage.totalCostUSD !== undefined ? `Usage (${formatUSD(usage.totalCostUSD)})` : 'Usage'}>
      <div className={styles.scroll}>
        <table>
          <thead>
            <tr><th scope="col">Model</th><th scope="col">In</th><th scope="col">Cached</th><th scope="col">Out</th>{cost && <th scope="col">Cost</th>}</tr>
          </thead>
          <tbody>
            {usage.byModel.map((model) => (
              <tr key={model.model}>
                <th scope="row">{model.model}</th>
                <td>{formatTokens(model.inputTokens + model.cacheCreationTokens)}</td>
                <td>{formatTokens(model.cacheReadTokens)}</td>
                <td>{formatTokens(model.outputTokens)}</td>
                {cost && <td>{model.costUSD === undefined ? '' : formatUSD(model.costUSD)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {(usage.linesAdded || usage.linesRemoved) ? <p className={styles.dim}>{usage.linesAdded ?? 0} lines added, {usage.linesRemoved ?? 0} removed</p> : null}
    </Section>
  )
}

function FromDetail({ detail, session: { key, cwd, can } }: { detail: Detail; session: Session }) {
  const { subagents = [], filesModified, userMessages } = detail
  return (
    <>
      {subagents.length > 0 && (
        <Section id="session-subagents" title={`Subagents (${subagents.length})`}>
          <Folded items={subagents} limit={20}>
            {({ agentId, type, description, model, toolCalls, outputTokens }) => (
              <li key={agentId} id={`session-subagent-${agentId}`}>
                {type}{description && `: ${description}`}
                <span className={styles.dim}> {[model, `${toolCalls} tool calls`, `${formatTokens(outputTokens)} tokens out`].filter(Boolean).join(' · ')}</span>
              </li>
            )}
          </Folded>
        </Section>
      )}
      {filesModified.length > 0 && <Files sessionKey={key} files={filesModified} cwd={cwd} canReveal={can.reveal} />}
      {userMessages.length > 0 && (
        <Section id="session-prompts" title={`Prompts (${userMessages.length})`}>
          <Folded items={userMessages.map((message, index) => ({ ...message, index })).reverse()} limit={10}>
            {({ index, content, timestamp }) => (
              <li key={index}>
                {timestamp && <span className={styles.dim}>{new Date(timestamp).toLocaleString()}</span>}
                <LongText text={content} />
              </li>
            )}
          </Folded>
        </Section>
      )}
    </>
  )
}
