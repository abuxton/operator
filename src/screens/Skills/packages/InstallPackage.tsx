import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { OpenedPackages, Package, PackageChange, PackagePlan, PackageProgram, StagedPackage } from '../../../../core/packages'
import { GLOBAL, type SkillPlace } from '../../../../core/skills'
import { NavigationContext } from '../../../shell/navigation-context'
import { reasonOf } from '../../../shell/reason'
import { useKeys } from '../../../shell/useKeys'
import type { AgentLook } from '../../../shell/usePlugins'
import sessions from '../../Sessions/Sessions.module.css'
import styles from '../install/Install.module.css'
import page from '../Skills.module.css'
import { count, oneOf, refusalOf } from '../words'
import { Change } from './Change'
import { StagedPackageView } from './StagedPackage'

/** Where it starts. With `source`, that is opened at once, and `name` in it. With `updating`, its newer version is read and takes its place. */
export interface PackageStart { agent: string; word: string; placeId: string; source?: string; name?: string; updating?: Package }

/** How many offers there are before they get a search. */
const MANY = 12

/** From a source to an installed package: open it, read one, and install it with the agent's own program. */
export function InstallPackage({ start, look, places, onChanged, onClose }: {
  start: PackageStart
  look?: AgentLook
  places: SkillPlace[]
  onChanged(): Promise<void>
  onClose(): void
}) {
  const { agent, word, updating } = start
  const agentName = look?.name ?? agent
  const goTo = useContext(NavigationContext)
  const [program, setProgram] = useState<PackageProgram | null>(null)
  const [typed, setTyped] = useState(start.source ?? '')
  const [busy, setBusy] = useState('')
  const [opened, setOpened] = useState<Pick<OpenedPackages, 'id' | 'source' | 'offers'> | null>(null)
  const [staged, setStaged] = useState<StagedPackage | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [placeId, setPlace] = useState(start.placeId)
  const [done, setDone] = useState<PackageChange | null>(null)
  const [problem, setProblem] = useState('')
  const [text, setText] = useState('')
  const heading = useRef<HTMLHeadingElement>(null)

  const check = useCallback(() => {
    setProgram(null)
    setProblem('')
    window.operator.packages.program(agent).then(setProgram, (error) => setProblem(reasonOf(error)))
  }, [agent])
  useEffect(check, [check])

  // Only one source is open at a time, and none once this is gone.
  const current = useRef('')
  const close = useCallback(() => {
    if (current.current) void window.operator.packages.close(current.current).catch(console.error)
    current.current = ''
  }, [])
  useEffect(() => close, [close])

  const stage = useCallback(async (id: string, name: string) => {
    setBusy(`Fetching ${name}`)
    setProblem('')
    try {
      const next = await window.operator.packages.stage(id, name)
      if (current.current === id) setStaged(next)
    } catch (error) {
      if (current.current === id) setProblem(reasonOf(error))
    }
    if (current.current === id) setBusy('')
  }, [])
  const open = useCallback(async (source: string, name?: string) => {
    close()
    const id = crypto.randomUUID()
    current.current = id
    setBusy(`Opening ${source}`)
    setProblem('')
    try {
      const next = await window.operator.packages.open(agent, source, id)
      if (current.current !== id) return
      setOpened(next)
      if (name && next.offers.some((offer) => offer.name === name && !offer.runsOnInstall)) return await stage(id, name)
    } catch (error) {
      if (current.current === id) setProblem(reasonOf(error))
    }
    if (current.current === id) setBusy('')
  }, [agent, close, stage])
  const readNew = useCallback(async (one: Package) => {
    close()
    const id = crypto.randomUUID()
    current.current = id
    setBusy(`Fetching ${one.name}`)
    try {
      const next = await window.operator.packages.check(one.key, id)
      if (current.current !== id) return
      if (next.staged) {
        setOpened({ id, source: one.source ?? '', offers: [] })
        setStaged(next.staged)
      } else setProblem('There is no new version number any more')
    } catch (error) {
      if (current.current === id) setProblem(reasonOf(error))
    }
    if (current.current === id) setBusy('')
  }, [close])

  const found = program !== null && 'path' in program
  const { source, name: first } = start
  useEffect(() => {
    if (!found) return
    if (updating) void readNew(updating)
    else if (source) void open(source, first)
  }, [found, source, first, updating, open, readNew])

  const step = done ? 'result' : confirming ? 'confirm' : busy ? 'busy' : staged ? 'read' : opened ? 'offers' : 'source'
  const back = () => {
    if (step === 'result') onClose()
    else if (step === 'confirm') setConfirming(false)
    else if (step === 'read' && !updating && opened!.offers.length > 1) setStaged(null)
    else if (step === 'offers' && !source) { close(); setOpened(null) }
    else if (step === 'busy' && !source && !updating) { close(); setBusy(''); setOpened(null) }
    else onClose()
  }
  useKeys({ back })
  // What was read has a heading of its own, which takes the focus.
  useEffect(() => { if (step !== 'read') heading.current?.focus({ preventScroll: true }); heading.current?.closest('[data-scroll]')?.scrollTo(0, 0) }, [step])

  const settle = async (change: PackageChange) => {
    setDone(change)
    await onChanged()
  }
  const place = places.find(({ id }) => id === placeId)
  const plan = useMemo((): PackagePlan | null => (updating ? { do: 'update', key: updating.key } : opened && staged ? { do: 'install', id: opened.id, name: staged.name, placeId } : null), [updating, opened, staged, placeId])
  const shown = opened?.offers.filter(({ name, description }) => `${name} ${description}`.toLowerCase().includes(text.trim().toLowerCase())) ?? []
  const title = { source: `Install ${oneOf(word)} for ${agentName}`, busy, offers: opened?.source, read: updating ? `Update ${updating.name}` : 'Read it first', confirm: 'Before you install', result: 'What happened' }[step]
  return (
    <section id="package-install" className={styles.install} aria-labelledby="install-title">
      <header>
        <button className={sessions.button} onClick={back}>{step === 'busy' ? 'CANCEL' : 'BACK'}</button>
        <h2 ref={heading} id="install-title" tabIndex={-1}>{title}</h2>
      </header>
      {problem && <p role="alert" className={sessions.problem}>ERROR: {problem}</p>}

      {step === 'source' && program && 'problem' in program && (
        <>
          <p>
            {program.problem === 'too-old' ? `The ${program.program} here is version ${program.found}. Operator needs ${program.least} or later` : `Operator couldn’t find the program ${program.program}${program.least ? `, ${program.least} or later` : ''}. It needs it`}
            {' '}to install, update and remove {word}s, because it does that with {agentName}’s own commands. Everything else works without it. The page of {agentName} in PLUGINS says how to get it, and where to set its path.
          </p>
          <div className={styles.picks}>
            <button className={sessions.button} onClick={() => goTo('plugins', { section: agent })}>OPEN THE PAGE OF {agentName.toUpperCase()}</button>
            <button className={sessions.button} onClick={check}>CHECK AGAIN</button>
          </div>
        </>
      )}
      {step === 'source' && found && !source && !updating && (
        <form className={styles.source} onSubmit={(event) => { event.preventDefault(); if (typed.trim()) void open(typed.trim()) }}>
          <label htmlFor="package-source">Where the {word}s are</label>
          <div>
            <input id="package-source" value={typed} placeholder="owner/repo" spellCheck={false} autoCapitalize="off" aria-describedby="package-source-help" onChange={(event) => setTyped(event.target.value)} />
            <button className={`${sessions.button} ${styles.main}`} aria-disabled={!typed.trim()}>OPEN</button>
          </div>
          <p id="package-source-help" className={sessions.dim}>A repository on GitHub as owner/repo, an address that starts with https://, or the whole path of a folder on this computer.</p>
          <p className={sessions.dim}>Nothing is installed yet. Operator has {agentName} fetch it into a folder of Operator’s own, apart from your settings, so that you can read it first.</p>
          <p className={sessions.dim}>{oneOf(word)[0].toUpperCase() + oneOf(word).slice(1)} can do more than a skill: it can bring programs that run by themselves. Nobody rates them.</p>
        </form>
      )}
      {step === 'busy' && <p role="status" className={sessions.dim}>This can take a minute…</p>}

      {step === 'offers' && opened && (
        <>
          <p>{count(opened.offers.length, word)} here. Open one to read it.</p>
          {opened.offers.length > MANY && (
            <div className={styles.source}><label htmlFor="package-search">Search</label><div><input id="package-search" type="search" value={text} onChange={(event) => setText(event.target.value)} /></div></div>
          )}
          <ul className={page.offers} aria-label={`What ${opened.source} has`}>
            {shown.map(({ name, description, runsOnInstall }) => (
              <li key={name}>
                {runsOnInstall ? (
                  <div>
                    <b>{name}</b> <span className={page.tag} data-loaded="no">RUNS WHEN INSTALLED</span>
                    <p>{description}</p>
                    <p>This one has to be installed in {agentName} itself, because that runs a command on your computer first: <code>{runsOnInstall}</code></p>
                  </div>
                ) : <button onClick={() => void stage(opened.id, name)}><b>{name}</b><span>{description || 'It doesn’t say what it is for.'}</span></button>}
              </li>
            ))}
          </ul>
          {!shown.length && <p>{opened.offers.length ? 'Nothing matches.' : `There is no ${word} here.`}</p>}
        </>
      )}

      {step === 'read' && opened && staged && (
        <>
          <StagedPackageView id={opened.id} source={opened.source} staged={staged} agent={agentName} word={word} onReviewed={() => setStaged({ ...staged, reviewed: true })} />
          {!refusalOf(staged, agentName) && (updating && plan ? (
            <div className={styles.confirm}>
              <Change plan={plan} name={staged.name} action="UPDATE" busyWords="UPDATING…" onDone={settle}>
                <p>{updating.version ? `Version ${updating.version}` : 'The version that you have'} is replaced by {staged.version ?? 'this one'}. {agentName} keeps no way back to the old one.</p>
                <p>Operator compares what arrives with what you saw here. If it differs, it switches the {word} off.</p>
              </Change>
            </div>
          ) : (
            <div className={styles.bar} role="group" aria-label="Install">
              <p role="status">{!staged.reviewed && <span className={styles.warning}>not reviewed</span>}</p>
              <button className={`${sessions.button} ${styles.main}`} onClick={() => setConfirming(true)}>INSTALL…</button>
            </div>
          ))}
        </>
      )}

      {step === 'confirm' && plan && staged && opened && (
        <div className={styles.confirm}>
          <p><b>{staged.name}</b>{staged.version && ` ${staged.version}`} for {agentName}, in
            {' '}<select className={page.where} aria-label="Where it works" value={placeId} onChange={(event) => setPlace(event.target.value)}>
              {places.map(({ id, name, dir }) => <option key={id} value={id}>{dir ? name : 'EVERYWHERE'}</option>)}
            </select>
          </p>
          {!staged.reviewed && <p className={styles.warning}>You haven’t marked it as reviewed.</p>}
          <Change plan={plan} name={staged.name} action={`INSTALL ${place?.dir ? `IN ${place.name}` : 'EVERYWHERE'}`} busyWords="INSTALLING…" onDone={settle}>
            <p>{agentName} adds the {word} and its source <b>{opened.source}</b> to {placeId === GLOBAL ? 'your own settings' : `the settings of ${place?.name}. Whoever else works there and uses ${agentName} is asked for them too, once you share that file. Operator never commits anything`}.</p>
            <p>Operator compares what arrives with what you saw here. If it differs, it is taken out again. To undo it later, open the {word} in SKILLS and press REMOVE. That leaves the source in those settings.</p>
          </Change>
        </div>
      )}

      {step === 'result' && done && (
        <div className={styles.confirm}>
          <ul aria-label="Results">
            <li data-state={done.state === 'done' ? 'done' : 'undone'}><b>{staged?.name}</b>: {{ done: updating ? 'updated' : 'installed', undone: 'taken out again', off: 'switched off' }[done.state]}.{done.why && ` ${done.why}`}</li>
          </ul>
          {done.state === 'done' && <p>{agentName} uses it from its next session.</p>}
          <button className={`${sessions.button} ${styles.main}`} onClick={onClose}>SEE YOUR SKILLS</button>
        </div>
      )}
    </section>
  )
}
