import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Changed, InstallPlan } from '../../../../core/installing'
import type { Skill, SkillPlace } from '../../../../core/skills'
import { STAGE_LIMIT_MS, type Staged } from '../../../../core/staging'
import type { FoundProgram } from '../../../../core/tools'
import { reasonOf } from '../../../shell/reason'
import { useKeys } from '../../../shell/useKeys'
import type { AgentLook } from '../../../shell/usePlugins'
import sessions from '../../Sessions/Sessions.module.css'
import { NodeNeeded } from '../../Settings/NodeNeeded'
import { Collection } from './Collection'
import { Confirm } from './Confirm'
import styles from './Install.module.css'
import { Result } from './Result'
import { Update } from './Update'

/** Where installing starts. Without a source, the person names one. */
export interface InstallStart {
  placeId: string
  source?: string
  /** The skill in the collection to open first. */
  skillId?: string
  /** An installed skill to update to the one in the collection. */
  updating?: Skill
}

/** From here on it says that it is slow. */
const SLOW_MS = 10_000
/** A check that is done sooner would only flicker. */
const CHECKING_MS = 1000

/** Whether something has gone on for this long. */
function useLate(waiting: boolean, ms: number): boolean {
  const [late, setLate] = useState(false)
  useEffect(() => {
    if (!waiting) return
    const timer = setTimeout(() => setLate(true), ms)
    return () => { clearTimeout(timer); setLate(false) }
  }, [waiting, ms])
  return late
}

/** From a source to installed skills: fetch it, review what is in it, and say where it goes. */
export function Install({ start, places, agents, onChanged, onClose }: {
  start: InstallStart
  places: SkillPlace[]
  /** The agents that skills can be installed for. */
  agents: Map<string, AgentLook>
  /** Something was installed, so the list should be read again. */
  onChanged(): Promise<void>
  onClose(): void
}) {
  const [program, setProgram] = useState<FoundProgram | null>(null)
  const [typed, setTyped] = useState(start.source ?? '')
  const [fetching, setFetching] = useState('')
  /** What didn't come, to try again. */
  const [failed, setFailed] = useState('')
  const [staged, setStaged] = useState<Staged | null>(null)
  const [problem, setProblem] = useState('')
  const [placeId, setPlace] = useState(start.placeId)
  const [agentIds, setAgents] = useState<string[]>([])
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set())
  const [open, setOpen] = useState<string | undefined>(start.skillId)
  const [plan, setPlan] = useState<InstallPlan | null>(null)
  /** What is there already couldn't be found out. */
  const [unplanned, setUnplanned] = useState(false)
  const [tries, setTries] = useState(0)
  const [confirming, setConfirming] = useState(false)
  const [changed, setChanged] = useState<Changed[] | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)

  const look = useCallback(() => {
    setProgram(null)
    window.operator.skills.program().then(setProgram, (error) => setProblem(reasonOf(error)))
  }, [])
  useEffect(look, [look])

  // Only one collection is open at a time, and none once this is gone.
  const current = useRef('')
  const close = useCallback(() => {
    if (current.current) void window.operator.skills.close(current.current).catch(console.error)
    current.current = ''
  }, [])
  useEffect(() => close, [close])

  const fetchIt = useCallback(async (source: string) => {
    close()
    const id = crypto.randomUUID()
    current.current = id
    setFetching(source)
    setProblem('')
    setFailed('')
    try {
      const next = await window.operator.skills.open(source, id)
      if (current.current !== id) return
      setStaged(next)
      setOpen((now) => (next.skills.some((skill) => skill.id === now) ? now : next.skills.length === 1 ? next.skills[0].id : undefined))
    } catch (error) {
      if (current.current === id) {
        setProblem(reasonOf(error))
        setFailed(source)
      }
    }
    if (current.current === id) setFetching('')
  }, [close])
  const slow = useLate(Boolean(fetching), SLOW_MS)
  const found = program !== null && 'path' in program
  useEffect(() => { if (found && start.source) void fetchIt(start.source) }, [found, start.source, fetchIt])

  // What is there already depends on the place and the agents. Before any agent is chosen, all of them count.
  const everyone = useMemo(() => [...agents.keys()], [agents])
  const stagedId = staged?.id
  useEffect(() => {
    if (!stagedId || start.updating) return
    let mine = true
    setPlan(null)
    setUnplanned(false)
    window.operator.skills.plan(stagedId, agentIds.length ? agentIds : everyone, placeId)
      .then((next) => { if (mine) setPlan(next) }, (error) => {
        if (!mine) return
        setProblem(reasonOf(error))
        setUnplanned(true)
      })
    return () => { mine = false }
  }, [stagedId, agentIds, everyone, placeId, changed, start.updating, tries])
  const checking = useLate(Boolean(staged && !start.updating && !plan && !problem), CHECKING_MS)

  const chosen = staged && plan ? staged.skills.filter(({ id }) => ticked.has(id) && !plan.taken[id]) : []
  const place = places.find(({ id }) => id === placeId)
  const names = agentIds.map((id) => agents.get(id)?.name ?? id)

  const markReviewed = async (skillId: string) => {
    await window.operator.skills.markOpenReviewed(staged!.id, skillId)
    setStaged((now) => now && { ...now, skills: now.skills.map((skill) => (skill.id === skillId ? { ...skill, reviewed: true } : skill)) })
  }
  const settle = async (next: Changed[]) => {
    setChanged(next)
    setConfirming(false)
    setTicked(new Set(next.filter(({ state }) => state !== 'done').map(({ id }) => id)))
    await onChanged()
  }

  const cancel = () => { close(); setFetching(''); if (start.source) onClose() }
  const back = () => {
    if (changed) setChanged(null)
    else if (confirming) setConfirming(false)
    else if (fetching) cancel()
    else if (staged && !start.source) { close(); setStaged(null); setTicked(new Set()); setOpen(undefined) }
    else onClose()
  }
  useKeys({ back })
  const step = changed ? 'result' : confirming ? 'confirm' : staged ? 'collection' : fetching ? 'fetching' : 'source'
  useEffect(() => { heading.current?.focus({ preventScroll: true }); heading.current?.closest('[data-scroll]')?.scrollTo(0, 0) }, [step])

  // An update says so by itself.
  const gone = step === 'collection' && !start.updating && Boolean(start.skillId) && !staged!.skills.some(({ id }) => id === start.skillId)
  const title = { source: 'Install skills', fetching: `Fetching ${fetching}`, collection: staged?.source.source, confirm: 'Before you install', result: 'What happened' }[step]
  return (
    <section id="skill-install" className={styles.install} aria-labelledby="install-title">
      <header>
        <button className={sessions.button} onClick={back}>{step === 'fetching' ? 'CANCEL' : 'BACK'}</button>
        <h2 ref={heading} id="install-title" tabIndex={-1}>{title}</h2>
      </header>
      {problem && <p role="alert" className={sessions.problem}>ERROR: {problem}</p>}
      {step === 'collection' && unplanned && <p><button className={sessions.button} onClick={() => { setProblem(''); setTries((now) => now + 1) }}>TRY AGAIN</button></p>}
      {step === 'collection' && checking && <p role="status" className={sessions.dim}>Checking what is installed already…</p>}

      {step === 'source' && program && 'problem' in program && (
        <>
          <NodeNeeded found={program} />
          <button className={sessions.button} onClick={look}>CHECK AGAIN</button>
        </>
      )}
      {step === 'source' && found && (
        <form className={styles.source} onSubmit={(event) => { event.preventDefault(); if (typed.trim()) void fetchIt(typed) }}>
          <label htmlFor="skill-source">Where the skills are</label>
          <div>
            <input id="skill-source" value={typed} placeholder="owner/repo" spellCheck={false} autoCapitalize="off" aria-describedby="skill-source-help" onChange={(event) => setTyped(event.target.value)} />
            <button className={`${sessions.button} ${styles.main}`} aria-disabled={!typed.trim()}>{failed && typed === failed ? 'TRY AGAIN' : 'FETCH'}</button>
          </div>
          <p id="skill-source-help" className={sessions.dim}>A repository on GitHub as owner/repo, an address that starts with https://, or the whole path of a folder on this computer.</p>
          <p className={sessions.dim}>Nothing is installed yet. Operator fetches everything there into a folder of its own, where no agent looks, so that you can read it first.</p>
          <p className={sessions.dim}>It uses npx skills. That downloads the tool from npm, asks the repository’s host for its files, and asks skills.sh for the ratings of public repositories. They learn which repository you look at, and nothing about your projects or sessions.</p>
        </form>
      )}
      {step === 'source' && !program && !problem && <p role="status" className={sessions.dim}>Looking for npx…</p>}
      {step === 'fetching' && (
        <div role="status">
          <p className={sessions.dim}>Fetching the skills and reading what is in them…</p>
          {slow && <p>This takes longer than usual. Look for a window that asks you something, such as a password or a key for Git. Operator stops by itself after {STAGE_LIMIT_MS / 60_000} minutes.</p>}
        </div>
      )}

      {gone && <p role="status" className={sessions.problem}>“{start.skillId}” isn’t in this repository any more. skills.sh can still list a skill that was removed or renamed. Here is everything that is in it now.</p>}
      {step === 'collection' && staged && (start.updating
        ? <Update staged={staged} skill={start.updating} skillId={start.skillId!} onReviewed={markReviewed} onDone={(next) => settle([next])} />
        : <Collection staged={staged} plan={plan} ticked={ticked} chosen={chosen} open={open} places={places} placeId={placeId} agents={agents} agentIds={agentIds}
            onTick={setTicked} onOpen={setOpen} onReviewed={markReviewed} onPlace={setPlace} onAgents={setAgents} onInstall={() => setConfirming(true)} />)}
      {step === 'confirm' && staged && plan && <Confirm staged={staged} chosen={chosen} plan={plan} place={place} agentIds={agentIds} names={names} agents={agents} onDone={settle} />}
      {step === 'result' && changed && staged && <Result changed={changed} skills={staged.skills} place={start.updating ? places.find(({ id }) => start.updating!.places.includes(id)) : place} updated={Boolean(start.updating)} onClose={onClose} />}
    </section>
  )
}
