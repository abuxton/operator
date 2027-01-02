import { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { coverReviews } from '../../../core/packages'
import { countSkills, filterSkills, GLOBAL, isCalled, NO_SKILL_FILTER, type Skill, type SkillAgent, type SkillFilter, type SkillPlace } from '../../../core/skills'
import { ScreenHeader, Solid } from '../../ascii/Ascii'
import type { StreamTarget } from '../../rain/engine'
import { sectionTargets, useStreamTargets } from '../../rain/targets'
import { AgentMark } from '../../shell/AgentMark'
import { LinkContext, NavigationContext } from '../../shell/navigation-context'
import { reasonOf } from '../../shell/reason'
import { useKeys } from '../../shell/useKeys'
import { haveAnswered, useAgentLooks, usePlugins, type AgentLook, type Plugins } from '../../shell/usePlugins'
import { useSessions } from '../../shell/useSessions'
import screen from '../Screen.module.css'
import sessionStyles from '../Sessions/Sessions.module.css'
import { FindNew, SearchBar } from './find/FindNew'
import { useSearch } from './find/useSearch'
import { Install, type InstallStart } from './install/Install'
import { InstallPackage, type PackageStart } from './packages/InstallPackage'
import { PackagePage, PackageRow } from './packages/PackagePage'
import { usePackages } from './packages/usePackages'
import { SkillPage } from './SkillPage'
import { SkillRow } from './SkillRow'
import styles from './Skills.module.css'
import { useSkills } from './useSkills'
import { count, oneOf, REVIEW, SCOPES } from './words'

const NONE: Skill[] = []
const EMPTY_TARGETS = sectionTargets({ 'skill-places': 'Places' })
const rowId = (key: string) => `skill-${key}`

export default function SkillsScreen() {
  const plugins = usePlugins()?.plugins
  const sessions = useSessions()
  const agents = useAgentLooks(plugins)
  const goTo = useContext(NavigationContext)
  const answered = plugins !== undefined && haveAnswered(plugins)
  const states = plugins?.filter(({ kind }) => kind === 'agent').map(({ id, state }) => `${id} ${state}`).join()
  const { list, error: unreadable, reload: reloadSkills } = useSkills(`${answered} ${states}`)
  const { agents: packers, packages, error: packagesError, reload: reloadPackages } = usePackages(list)
  const error = unreadable || packagesError
  const reload = useCallback(async () => {
    await reloadSkills()
    await reloadPackages()
  }, [reloadSkills, reloadPackages])
  const ready = Boolean(unreadable) || (list !== null && answered && !list.agents.some(({ state }) => state === 'starting'))

  const [placeId, setPlace] = useState(GLOBAL)
  const [filter, setFilter] = useState<SkillFilter>(NO_SKILL_FILTER)
  const [chosen, choose] = useState<string | null>(null)
  const [installing, setInstalling] = useState<InstallStart | null>(null)
  const [installable, setInstallable] = useState<string[]>([])
  useEffect(() => { window.operator.skills.installable().then(setInstallable, console.error) }, [])
  const [packing, setPacking] = useState<PackageStart | null>(null)
  const [finding, setFinding] = useState(false)
  const search = useSearch()
  const field = useRef<HTMLInputElement>(null)
  const [problem, setProblem] = useState('')
  const act = (action: Promise<unknown>) => void action.then(reload).then(() => setProblem(''), (reason) => setProblem(reasonOf(reason)))

  const all = useMemo(() => coverReviews(list?.skills ?? NONE, packages), [list, packages])
  const matching = useMemo(() => filterSkills(all, filter), [all, filter])
  const places = list?.places ?? []
  const place = places.find(({ id }) => id === placeId) ?? places[0]
  const here = useMemo(() => matching.filter(({ places: where }) => where.includes(place?.id)), [matching, place?.id])
  const open = all.find(({ key }) => key === chosen)
  const openPackage = packages.find(({ key }) => key === chosen)
  const wordOf = (agent: string) => packers.find((each) => each.agent === agent)?.word ?? 'package'
  // They have no description and no scope of a skill, so a search for those finds none of them.
  const packagesHere = packages.filter((each) => each.places.includes(place?.id) && !filter.scope && (!filter.review || each.review === filter.review)
    && each.name.toLowerCase().includes(filter.text.trim().toLowerCase()))
  const filtering = filter !== NO_SKILL_FILTER

  // A link waits for the first whole list, and is followed once.
  const link = useContext(LinkContext)
  const followed = useRef<typeof link>(null)
  useEffect(() => {
    if (!link || !('skill' in link) || !ready || !list || followed.current === link) return
    followed.current = link
    const skill = list.skills.find((each) => each.agent === link.agent && isCalled(each, link.skill))
    if (skill) {
      setFilter(NO_SKILL_FILTER)
      setPlace(skill.places[0])
      setFinding(false)
      choose(skill.key)
    } else if (link.session) goTo('sessions', link.session)
  }, [link, ready, list, goTo])

  const root = useRef<HTMLDivElement>(null)
  const left = useRef<{ key: string; top: number } | null>(null)
  const scroller = () => root.current?.closest('[data-scroll]')
  const show = useCallback((key: string) => {
    left.current = { key, top: scroller()?.scrollTop ?? 0 }
    setFinding(false)
    choose(key)
  }, [])
  const back = () => choose(null)
  // A skill opens at its top, and the list comes back where it was.
  useLayoutEffect(() => {
    const element = scroller()
    if (!element) return
    if (chosen) element.scrollTop = 0
    else if (left.current) {
      element.scrollTop = left.current.top
      document.getElementById(rowId(left.current.key))?.focus({ preventScroll: true })
    }
  }, [chosen])
  useKeys((open || openPackage) && !installing && !packing && !finding ? { back: (_, event) => { event.preventDefault(); back() } } : {})

  const targets = useMemo((): StreamTarget[] => (here.length ? here.slice(0, 40).map((skill) => ({
    id: skill.key, label: skill.name, weight: skill.review === 'reviewed' ? 0.5 : 1, speed: skill.facts !== 0 ? 0.7 : 0.4,
    accent: agents.get(skill.agent)?.color, glyphs: agents.get(skill.agent)?.glyphs, activate: () => show(skill.key),
  })) : EMPTY_TARGETS), [here, agents, show])
  useStreamTargets(targets, { ready })

  const usedIn = (skill: Skill) => (sessions ?? []).filter(({ agent, threads }) =>
    agent === skill.agent && threads?.some(({ kind, label }) => kind === 'skill' && isCalled(skill, label))).length
  const sharing = (skill: Skill): AgentLook[] => [...new Set(all.filter(({ agent, folderId, places: where, notLoaded }) =>
    folderId === skill.folderId && agent !== skill.agent && !notLoaded && where.some((id) => skill.places.includes(id))).map(({ agent }) => agent))].flatMap((id) => agents.get(id) ?? [])
  const inOrder = (list?.agents ?? []).filter(({ id }) => !filter.agent || id === filter.agent)
    .map((agent) => ({ agent, skills: here.filter((skill) => skill.agent === agent.id), packages: packagesHere.filter((each) => each.agent === agent.id) }))
    // Those with something to see first, and those that can't have any last.
    .sort((a, b) => Number(b.skills.length + b.packages.length > 0) - Number(a.skills.length + a.packages.length > 0) || Number(a.agent.state === 'none') - Number(b.agent.state === 'none'))
  const canInstall = useMemo(() => new Map([...agents].filter(([id]) => installable.includes(id) && list?.agents.some((agent) => agent.id === id))), [agents, installable, list])
  const toReview = countSkills(all.filter(({ review }) => review !== 'reviewed'))

  return (
    <div ref={root} className={`${screen.screen} ${sessionStyles.wide}`}>
      <ScreenHeader label="SKILLS" solid="cartridge">
        {ready && list ? <>{count(countSkills(all), 'skill')} · {toReview ? `${toReview} to review` : 'all reviewed'}</> : 'Instructions that your agents load when they need them.'}
      </ScreenHeader>
      {(problem || error) && <p role="alert" className={sessionStyles.problem}>ERROR: {problem || error}</p>}
      {!ready && <p className={screen.dim}>Looking for skills…</p>}
      {ready && list && installing && (
        <Install start={installing} places={places} agents={canInstall} onChanged={reload} onClose={() => { setInstalling(null); if (installing.updating) choose(installing.updating.key) }} />
      )}
      {ready && list && packing && (
        <InstallPackage start={packing} look={agents.get(packing.agent)} places={places} onChanged={reload} onClose={() => setPacking(null)} />
      )}
      {ready && list && !installing && !packing && (
        <>
          {canInstall.size > 0 && (
            <>
              <SearchBar search={search} field={field} onSearch={() => setFinding(true)} />
              <div role="group" aria-label="Show" className={styles.views}>
                <button className={sessionStyles.button} aria-pressed={finding} onClick={() => setFinding(true)}>FIND NEW</button>
                <button className={sessionStyles.button} aria-pressed={!finding} onClick={() => setFinding(false)}>INSTALLED {countSkills(all)}</button>
              </div>
            </>
          )}
          {finding && place ? (
            <FindNew search={search} place={place} onInstall={(start) => setInstalling({ ...start, placeId: place.id })} />
          ) : (
            <>
              <Filters filter={filter} agents={agents} skills={all} onChange={setFilter} />
              <p className={screen.spoken} aria-live="polite">{filtering && `${countSkills(matching)} of ${countSkills(all)} skills match.`}</p>
              <div className={styles.layout}>
                <PlaceList places={places} skills={matching} current={place?.id} onChoose={(id) => { setPlace(id); choose(null) }} onAdd={() => act(window.operator.skills.addProject())} />
                <div className={styles.pane} data-pane data-start>
                  {open && place ? (
                    <SkillPage key={open.key} skill={open} placeDir={place.dir} agent={agents.get(open.agent)} others={sharing(open)} used={usedIn(open)} onReviewed={reload} onBack={back}
                      onInstall={(start) => setInstalling({ ...start, placeId: place.id })} onRemoved={async () => { back(); await reload() }} />
                  ) : openPackage && place ? (
                    <PackagePage key={openPackage.key} item={openPackage} word={wordOf(openPackage.agent)} agent={agents.get(openPackage.agent)} onBack={back} onSkill={show}
                      skills={here.filter(({ agent, pluginName }) => agent === openPackage.agent && pluginName === openPackage.name)}
                      onOpen={(start) => setPacking({ ...start, agent: openPackage.agent, word: wordOf(openPackage.agent), placeId: place.id })} onRemoved={async () => { back(); await reload() }} />
                  ) : chosen ? (
                    <section>
                      <p role="status">It is no longer there.</p>
                      <button className={sessionStyles.button} onClick={back}>BACK</button>
                    </section>
                  ) : place && (
                    <>
                      <header className={styles.place}>
                        <h2>{place.name}</h2>
                        <span>{place.dir ?? 'for every project on this computer'}</span>
                        {canInstall.size > 0 && <button className={`${sessionStyles.button} ${styles.main}`} onClick={() => setInstalling({ placeId: place.id })}>INSTALL SKILLS</button>}
                        {canInstall.size > 0 && place.dir && <button className={sessionStyles.button} onClick={() => { setFinding(true); field.current?.focus() }}>FIND A SKILL FOR THIS PROJECT</button>}
                        {packers.map(({ agent, word }) => (
                          <button key={agent} className={sessionStyles.button} onClick={() => setPacking({ agent, word, placeId: place.id })}>INSTALL {oneOf(`${agents.get(agent)?.name ?? agent} ${word}`).toUpperCase()}</button>
                        ))}
                        {place.added && <button className={sessionStyles.button} onClick={() => act(window.operator.skills.removeProject(place.id))}>TAKE AWAY</button>}
                      </header>
                      {!all.length && <Nowhere plugins={plugins ?? []} />}
                      {all.length > 0 && filtering && !here.length && !packagesHere.length && (
                        <section className={sessionStyles.empty}>
                          <h3>Nothing matches here</h3>
                          <button className={sessionStyles.button} onClick={() => setFilter(NO_SKILL_FILTER)}>CLEAR FILTERS</button>
                        </section>
                      )}
                      {inOrder.map(({ agent, skills, packages: own }) => {
                        if (filtering && !skills.length && !own.length) return null
                        return (
                          <AgentSkills key={agent.id} agent={agent} look={agents.get(agent.id)} place={place} plugins={plugins ?? []} any={skills.length > 0}
                            packages={own.length > 0 && (
                              <>
                                <h4>{wordOf(agent.id).toUpperCase()}S</h4>
                                <ul>{own.map((item) => <PackageRow key={item.key} id={rowId(item.key)} item={item} onOpen={() => show(item.key)} />)}</ul>
                              </>
                            )}
                            everywhere={countSkills(all.filter((skill) => skill.agent === agent.id && skill.places.includes(GLOBAL)))}>
                            {skills.map((skill) => (
                              <SkillRow key={skill.key} id={rowId(skill.key)} skill={skill} placeDir={place.dir} others={sharing(skill)} used={usedIn(skill)} onOpen={() => show(skill.key)} />
                            ))}
                          </AgentSkills>
                        )
                      })}
                    </>
                  )}
                </div>
              </div>
            </>
          )}
        </>
      )}
    </div>
  )
}

/** GLOBAL, and the projects. Those without skills of their own are folded away until asked for. */
function PlaceList({ places, skills, current, onChoose, onAdd }: {
  places: SkillPlace[]; skills: Skill[]; current?: string; onChoose(id: string): void; onAdd(): void
}) {
  const [all, setAll] = useState(false)
  const counted = places.map((place) => ({ ...place, skills: countSkills(skills.filter(({ places: where }) => where.includes(place.id))) }))
  const shown = counted.filter(({ id, skills: n, added }) => all || n > 0 || added || id === GLOBAL || id === current)
  const rest = counted.length - shown.length
  return (
    <nav id="skill-places" className={styles.places} aria-label="Places">
      <p>Projects come from your sessions.</p>
      <button className={sessionStyles.button} onClick={onAdd}>ADD A FOLDER</button>
      <ul>
        {shown.map(({ id, name, dir, sessions, added, skills: n }) => (
          <li key={id}>
            <button aria-current={id === current || undefined} title={dir} onClick={() => onChoose(id)}>
              <b>{name}</b><span aria-label={count(n, 'skill')}>{n}</span>
              <small>{id === GLOBAL ? 'everywhere' : sessions || !added ? count(sessions, 'session') : 'added by you'}</small>
            </button>
          </li>
        ))}
      </ul>
      {rest > 0 && <button className={styles.more} onClick={() => setAll(true)}>{rest} MORE WITHOUT {rest === 1 ? 'ITS' : 'THEIR'} OWN</button>}
    </nav>
  )
}

function AgentSkills({ agent, look, place, plugins, any, everywhere, packages, children }: {
  agent: SkillAgent; look?: AgentLook; place: SkillPlace; plugins: Plugins; any: boolean; everywhere: number; packages: React.ReactNode; children: React.ReactNode
}) {
  const name = look?.name ?? agent.id
  const clients = plugins.filter((plugin) => plugin.kind === 'platform' && plugin.agent === agent.id && plugin.state !== 'disabled')
  const line = {
    listed: any ? '' : place.id === GLOBAL ? 'None for every project.' : 'None of its own here.',
    none: `${name} has no skills.`,
    unknown: `The plugin for ${name} doesn’t say whether it has skills.`,
    starting: 'Still starting.',
    failed: `Its skills couldn’t be read: ${agent.reason ?? 'the plugin stopped'}.`,
  }[agent.state]
  const also = place.id !== GLOBAL && agent.state === 'listed' && everywhere > 0 && `${count(everywhere, 'global skill')} also ${everywhere === 1 ? 'works' : 'work'} here.`
  return (
    <section className={styles.agent} aria-label={name}>
      <h3>
        <b style={{ color: look?.color }} aria-hidden="true"><AgentMark {...look} /></b> {name}
        {agent.state === 'listed' && clients.map(({ id, name: client }) => <span key={id} className={styles.client}>{client}</span>)}
      </h3>
      {(line || also) && <p data-failed={agent.state === 'failed' || undefined}>{[line, also].filter(Boolean).join(' ')}</p>}
      {any && <ul>{children}</ul>}
      {packages}
    </section>
  )
}

/** Without any skills: where Operator looked. */
function Nowhere({ plugins }: { plugins: Plugins }) {
  const looked = plugins.filter(({ kind, state }) => kind === 'agent' && state !== 'disabled')
    .map(({ id, name, access }) => ({ id, name, folders: access.reads.filter((each) => /skills/i.test(each)) })).filter(({ folders }) => folders.length)
  return (
    <section className={sessionStyles.empty}>
      <Solid name="jack" />
      <h3>No skills yet</h3>
      {looked.length > 0 && <p>Operator looked here:</p>}
      <ul>{looked.map(({ id, name, folders }) => <li key={id}><b>{name}</b>: {folders.join('; ')}</li>)}</ul>
    </section>
  )
}

function Filters({ filter, agents, skills, onChange }: { filter: SkillFilter; agents: Map<string, AgentLook>; skills: Skill[]; onChange(filter: SkillFilter): void }) {
  const change = (patch: Partial<SkillFilter>) => {
    const next = { ...filter, ...patch }
    onChange(Object.values(next).some(Boolean) ? next : NO_SKILL_FILTER)
  }
  const having = [...agents].filter(([id]) => skills.some(({ agent }) => agent === id))
  const choice = (field: 'agent' | 'scope' | 'review', label: string, options: [string, string][]) => (options.length > 1 || filter[field]) && (
    <label>
      <span>{label}</span>
      <select value={filter[field]} onChange={(event) => change({ [field]: event.target.value })}>
        <option value="">Any</option>
        {options.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
      </select>
    </label>
  )
  const present = (Object.entries(SCOPES) as [Skill['scope'], string][]).filter(([scope]) => skills.some((skill) => skill.scope === scope))
  const sentence = (words: string) => words[0] + words.slice(1).toLowerCase()
  return (
    <div className={sessionStyles.filters} role="search" aria-label="Filter skills">
      <label className={sessionStyles.search}>
        <span>Search</span>
        <input type="search" value={filter.text} placeholder="name, what it is for" onChange={(event) => change({ text: event.target.value })} />
      </label>
      {choice('agent', 'Agent', having.map(([id, { name }]) => [id, name]))}
      {choice('scope', 'From', present)}
      {choice('review', 'Review', Object.entries(REVIEW).map(([value, name]) => [value, sentence(name)]))}
    </div>
  )
}
