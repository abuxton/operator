import { useEffect, useRef, useState } from 'react'
import type { Package } from '../../../../core/packages'
import { GLOBAL, type Skill } from '../../../../core/skills'
import { Confirm as Ask } from '../../../ascii/Confirm'
import { ExternalLink } from '../../../shell/ExternalLink'
import { reasonOf } from '../../../shell/reason'
import type { AgentLook } from '../../../shell/usePlugins'
import sessions from '../../Sessions/Sessions.module.css'
import install from '../install/Install.module.css'
import { ReviewTag } from '../SkillRow'
import styles from '../Skills.module.css'
import { pageOf } from '../words'
import type { PackageStart } from './InstallPackage'
import { usePlan } from './usePlan'

export const PackageTags = ({ item }: { item: Package }) => <>{!item.enabled && <span className={styles.tag} data-loaded="no">SWITCHED OFF</span>} <ReviewTag review={item.review} /></>

export function PackageRow({ id, item, onOpen }: { id: string; item: Package; onOpen(): void }) {
  return (
    <li>
      <button id={id} className={styles.row} onClick={onOpen}>
        <b className={styles.name}>{item.name}</b>
        <span className={styles.from}>{item.version}</span>
        <span className={styles.state}><PackageTags item={item} /></span>
        <span className={styles.about}>{item.source ? `from ${item.source}` : 'Where it came from isn’t known.'}</span>
        <span className={styles.figures}>{item.live ? 'read from its folder' : item.updatesItself && 'updates itself'}</span>
      </button>
    </li>
  )
}

/** One installed package, and what can be done with it: read it at its source, update it, remove it. */
export function PackagePage({ item, word, agent, skills, onSkill, onOpen, onRemoved, onBack }: {
  item: Package
  word: string
  agent?: AgentLook
  /** The skills that it brought. */
  skills: Skill[]
  onSkill(key: string): void
  onOpen(start: Pick<PackageStart, 'source' | 'name' | 'updating'>): void
  onRemoved(): Promise<void>
  onBack(): void
}) {
  const agentName = agent?.name ?? item.agent
  const [checked, setChecked] = useState<'busy' | 'same' | { version?: string } | null>(null)
  const [asking, setAsking] = useState(false)
  const [deleteData, setDeleteData] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [problem, setProblem] = useState('')
  const lines = usePlan(asking ? { do: 'remove', key: item.key, deleteData } : null, setProblem)
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { heading.current?.focus({ preventScroll: true }) }, [])
  const fixed = item.scope === 'other'
  const address = item.source && pageOf(item.source)

  const check = () => {
    setChecked('busy')
    setProblem('')
    const id = crypto.randomUUID()
    window.operator.packages.check(item.key, id).then(({ version, staged }) => {
      // It is fetched again when the person wants to read it, so nothing stays open behind this page.
      if (staged) void window.operator.packages.close(id).catch(console.error)
      setChecked(staged ? { version } : 'same')
    }, (error) => { setChecked(null); setProblem(reasonOf(error)) })
  }
  const remove = () => {
    setAsking(false)
    setRemoving(true)
    window.operator.packages.change({ do: 'remove', key: item.key, deleteData }).then(onRemoved).catch((error) => { setRemoving(false); setProblem(reasonOf(error)) })
  }
  const facts: [string, React.ReactNode][] = [
    ['From', item.source ? <>{item.source}{address && <> <ExternalLink href={address}>Open it on {new URL(address).hostname}</ExternalLink></>}</> : 'not known'],
    ['Version', item.version ?? 'not said'],
    ['Works in', item.projectDir ?? (item.places.includes(GLOBAL) ? 'every project' : 'not known')],
  ]
  return (
    <article className={styles.page} aria-labelledby="package-name">
      <button className={sessions.button} onClick={onBack}>BACK</button>
      <header>
        <h2 ref={heading} id="package-name" tabIndex={-1}>{item.name}</h2>
        <PackageTags item={item} />
      </header>
      {problem && <p role="alert" className={sessions.problem}>ERROR: {problem}</p>}
      <p className={styles.lead}>{word[0].toUpperCase() + word.slice(1)} for {agentName}.{!item.enabled && ` It is switched off. Switch it on in ${agentName}.`}</p>
      <dl>{facts.map(([term, value]) => <div key={term}><dt>{term}</dt><dd>{value}</dd></div>)}</dl>
      {item.live && <p>{agentName} reads it from its folder, so what changes there counts at once and there is nothing to update.</p>}
      {item.updatesItself && <p>{agentName} updates it by itself.</p>}
      {item.review === 'changed' && <p className={install.warning}>It isn’t what it was when you reviewed it.</p>}
      {fixed ? <p>Operator only shows this one. It didn’t come from your own settings or a project’s, so it can’t be changed here.</p> : (
        <div className={install.picks}>
          {item.source && <button className={sessions.button} onClick={() => onOpen({ source: item.source, name: item.name })}>READ IT AT ITS SOURCE</button>}
          {item.source && !item.live && <button className={sessions.button} aria-disabled={checked === 'busy'} onClick={() => { if (checked !== 'busy') check() }}>CHECK FOR UPDATES</button>}
          {typeof checked === 'object' && checked && <button className={`${sessions.button} ${styles.main}`} onClick={() => onOpen({ updating: item })}>READ THE NEW VERSION</button>}
          <button className={sessions.button} aria-disabled={removing} onClick={() => { if (!removing) { setDeleteData(false); setAsking(true) } }}>{removing ? 'REMOVING…' : 'REMOVE'}</button>
        </div>
      )}
      <p role="status">{checked === 'busy' ? 'Looking…' : checked === 'same' ? `No new version number. ${agentName} only updates when that changes.` : checked && `There is a new version${checked.version ? `: ${checked.version}` : ''}.`}</p>
      {skills.length > 0 && (
        <section>
          <h3>Its skills here</h3>
          <div className={install.picks}>{skills.map(({ key, name }) => <button key={key} className={sessions.button} onClick={() => onSkill(key)}>{name}</button>)}</div>
        </section>
      )}
      {asking && (
        <Ask title={`Remove ${item.name}?`} action="REMOVE" onConfirm={remove} onCancel={() => setAsking(false)}>
          {agentName} loses it {item.projectDir ? `in ${item.projectDir}` : 'in every project'}. Its source stays in {item.projectDir ? 'that project’s settings, a file that you may share with others' : 'your settings'}, because others can come from it. Nothing from it is used by itself. To take the source out too, use {agentName} itself. This runs: {(lines ?? []).map((line) => <code key={line}>{line}</code>)}
          <label className={install.read}>
            <input type="checkbox" checked={deleteData} onChange={(event) => setDeleteData(event.target.checked)} />
            <span>Also delete what the {word} saved. That can’t be undone.</span>
          </label>
        </Ask>
      )}
    </article>
  )
}
