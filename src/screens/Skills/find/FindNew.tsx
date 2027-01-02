import { useEffect, useState } from 'react'
import { matchesKitPhrase } from '../../../../core/eggs'
import { formatTokens } from '../../../../core/format'
import { GLOBAL, type SkillPlace } from '../../../../core/skills'
import { maybeOwner, type FoundSkill } from '../../../../core/skills-search'
import { KitDrop } from '../../../eggs/KitDrop'
import { SceneLink } from '../../../eggs/SceneLink'
import type { Phase, StreamTarget } from '../../../rain/engine'
import { Fall } from '../../../rain/Fall'
import { ExternalLink } from '../../../shell/ExternalLink'
import { useSettings } from '../../../shell/settings-context'
import { useLook } from '../../../theme/look'
import screen from '../../Screen.module.css'
import sessions from '../../Sessions/Sessions.module.css'
import type { InstallStart } from '../install/Install'
import { count } from '../words'
import styles from './Find.module.css'
import type { Search } from './useSearch'

const RAIN: StreamTarget[] = [{ id: 'search', label: '', weight: 0.8, speed: 1, activate: () => {} }]
const idOf = ({ source, id }: FoundSkill) => `found-${source}/${id}`

/** The line to search with. Its first words are fixed, and never part of what is sent. */
export function SearchBar({ search, field, onSearch }: { search: Search; field: React.RefObject<HTMLInputElement>; onSearch(): void }) {
  const waiting = Boolean(search.asked && !search.asked.found && !search.asked.problem)
  const { settings } = useSettings()
  const [delivering, setDelivering] = useState(false)
  /** The words that brought the kit. The link stays for as long as they do. */
  const [delivered, setDelivered] = useState<string>()
  const submit = () => {
    if (settings.surprises && matchesKitPhrase(search.typed)) return setDelivering(true)
    search.ask()
    onSearch()
  }
  return (
    <form role="search" aria-label="Find new skills" className={styles.search} onSubmit={(event) => { event.preventDefault(); submit() }}>
      <div>
        <label htmlFor="skill-need">Operator, I need…</label>
        <input ref={field} id="skill-need" value={search.typed} maxLength={300} autoComplete="off" spellCheck={false} aria-describedby="skill-need-help" onChange={(event) => search.type(event.target.value)} />
        <button aria-disabled={waiting}>SEARCH</button>
      </div>
      <p id="skill-need-help">Sends these words, together, one by one and as names on GitHub, to skills.sh, a public list of skills, when you press Return. Nothing about your projects or sessions.</p>
      <span role="status" className={screen.spoken}>{delivering && 'Kit delivered.'}</span>
      {delivering && <KitDrop onDone={() => { setDelivering(false); setDelivered(search.typed) }} />}
      {delivered === search.typed && settings.surprises && <p>Kit delivered. <SceneLink /></p>}
    </form>
  )
}

/** What skills.sh found. It has no descriptions, so a result opens its collection, where everything can be read. */
export function FindNew({ search: { asked, turn, fallen, setFallen, opened }, place, onInstall }: { search: Search; place: SkillPlace; onInstall(start: Omit<InstallStart, 'placeId'>): void }) {
  const { moving } = useLook()
  const waiting = Boolean(asked && !asked.found && !asked.problem)
  const falling = moving && turn !== fallen
  useEffect(() => { if (!moving && !waiting) setFallen(turn) }, [moving, waiting, turn, setFallen])
  const onPhase = (phase: Phase) => { if (phase === 'settled') setFallen(turn) }

  // Back from a collection, the result that led there has the focus again.
  useEffect(() => { if (opened.current) document.getElementById(opened.current)?.focus() }, [opened])

  const found = asked?.found
  const owner = asked && found ? maybeOwner(asked.words, found) : undefined
  const title = !asked || asked.problem ? '' : waiting ? `Searching for “${asked.words}”…` : found?.length ? `${count(found.length, 'skill')} for “${asked.words}”` : `No skills for “${asked.words}”`
  return (
    <>
      <div className={styles.other}>
        {place.id !== GLOBAL && <p>What you choose goes in {place.name}, unless you pick another place.</p>}
        <p>Know where it is already? <button className={sessions.button} onClick={() => onInstall({})}>NAME A REPOSITORY OR FOLDER</button></p>
      </div>
      <section id="skill-find" className={styles.find} aria-label="Find new" data-falling={falling || undefined}>
        <p role="status" className={styles.title}>{title}</p>
        {owner && <p>Is “{owner}” someone on GitHub? skills.sh doesn’t list everything. <button className={sessions.button} onClick={() => onInstall({ source: `${owner}/skills` })}>OPEN {owner}/skills</button></p>}
        {asked?.problem && <p role="alert" className={sessions.problem}>{asked.words ? 'ERROR: ' : ''}{asked.problem}</p>}
        {found && found.length > 0 && (
          <>
            <p className={screen.dim}>skills.sh counts the installs. Many installs don’t mean that a skill is safe. Open one to read it, and everything else in its collection.</p>
            <ul aria-label="Skills found">
              {found.map((skill) => (
                <li key={idOf(skill)}>
                  <button id={idOf(skill)} onClick={() => { opened.current = idOf(skill); onInstall({ source: skill.source, skillId: skill.id }) }}>
                    <b>{skill.name}</b>
                    <span>{count(skill.installs, 'install').replace(/^\d+/, formatTokens(skill.installs))}</span>
                    <small>{skill.source}</small>
                  </button>
                  <ExternalLink href={`https://github.com/${skill.source}`}>GITHUB</ExternalLink>
                </li>
              ))}
            </ul>
          </>
        )}
        {found && !found.length && <p>Try fewer words, or others.</p>}
        {!asked && <p>Say what it should do, such as “a skill to review a migration”, or who it is from and what it is called. You can read everything in a skill before you install it.</p>}
        {falling && <Fall key={turn} targets={RAIN} ready={!waiting} onPhase={onPhase} />}
      </section>
    </>
  )
}
