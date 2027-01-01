import { Fragment, type ReactNode } from 'react'
import type { PluginList, PluginStatus } from '../../../core/plugins'
import { goToSection } from '../../rain/targets'
import { AgentMark } from '../../shell/AgentMark'
import { CheckAgain } from './CheckAgain'
import { Document, Words } from './Document'
import { Needs } from './Needs'
import type { Act } from './Plugins'
import styles from './Plugins.module.css'
import { Problem } from './Problem'
import { helpFor, isOffline, needsChange, needsInstall, SECTIONS, type SectionId } from './sections'
import { SettingInput } from './SettingInput'
import { Retry, StateTag } from './StateTag'
import { Switch } from './Switch'
import { usePluginDocument } from './usePluginDocument'

type Plugin = PluginList['plugins'][number]

const ACCESS = [['reads', 'Reads'], ['writes', 'Writes'], ['network', 'Network']] as const

function Section({ id, children }: { id: SectionId; children: ReactNode }) {
  return <section id={id} aria-labelledby={`${id}-title`}><h2 id={`${id}-title`}>{SECTIONS[id].toUpperCase()}</h2>{children}</section>
}

/** What CHECK AGAIN found, in a few words. Why is beside it already. */
const foundWords = (platform: PluginStatus) => {
  if (platform.problem === 'not-installed') return 'Not found.'
  if (isOffline(platform)) return 'Still offline.'
  return platform.state === 'ready' ? 'It is ready.' : "It isn't ready."
}

interface Props { agent: Plugin; icons: boolean; platforms: Plugin[]; color: string; act: Act; onBack(): void }

/** Everything about one agent: what it needs, its settings, what it can't show, what it touches and its document. */
export function PluginPage({ agent, icons, platforms, color, act, onBack }: Props) {
  const document = usePluginDocument(agent.packageId)
  // An agent's clients can come from other packages.
  const packages = [...new Map([agent, ...platforms].map((plugin) => [plugin.packageId, plugin])).values()]
  const named = (plugin: Plugin) => packages.length > 1 && <h3>Package {plugin.packageId} {plugin.version}</h3>
  const every = platforms.length > 1 ? `All of ${agent.name}` : agent.name
  const changes = [agent, ...platforms].filter((each) => needsChange(each).length)
  const withSettings = platforms.filter(({ settings }) => settings.length)
  const withLimits = platforms.filter(({ limits }) => limits)
  const shared = needsInstall(agent)

  return (
    <article aria-labelledby="plugin-name">
      <button className={styles.action} onClick={onBack}>BACK</button>
      <header className={styles.top}>
        <b className={styles.sigil} style={{ color }} aria-hidden="true"><AgentMark sigil={agent.sigil} icon={icons ? agent.icon : undefined} /></b>
        <h1 id="plugin-name" tabIndex={-1}>{agent.name}</h1>
        <span className={styles.state}>{agent.version}</span>
        <Switch label={agent.name} on={agent.enabled} onChange={(on) => act(window.operator.plugins.setEnabled(agent.id, on))} />
      </header>
      {document?.lead && <p className={styles.lead}><Words parts={document.lead} /></p>}

      <Section id="plugin-requirements">
        {shared.length > 0 && <div className={styles.platform}><h3>{every}</h3><Needs needs={shared} /></div>}
        {platforms.map((platform) => {
          const own = needsInstall(platform)
          return (
            <div key={platform.id} role="group" aria-label={platform.name} className={styles.platform}>
              <div className={styles.line}>
                <h3 className={styles.platformName}>{platform.name}</h3>
                <StateTag platform={platform} agentOff={!agent.enabled} />
              </div>
              <Problem platform={platform} help={helpFor(agent, platform)} onHelp={goToSection} onPage />
              {platform.state !== 'disabled' && platform.problem !== 'wrong-os' && agent.enabled && <CheckAgain found={foundWords(platform)} />}
              <Retry platform={platform} act={act} />
              {own.length ? <Needs needs={own} /> : <p className={styles.facts}>{shared.length ? 'Nothing else to install.' : 'Nothing to install.'}</p>}
            </div>
          )
        })}
      </Section>

      <Section id="plugin-changes">
        {changes.length ? changes.map((each) => (
          <div key={each.id} className={styles.platform}><h3>{each === agent ? every : each.name}</h3><Needs needs={needsChange(each)} /></div>
        )) : <p>None needed.</p>}
      </Section>

      <Section id="plugin-settings">
        {withSettings.length ? withSettings.map(({ id, name, settings, values }) => (
          <div key={id} role="group" aria-label={name} className={styles.platform}>
            <h3>{name}</h3>
            {settings.map((field) => <SettingInput key={field.key} platformId={id} field={field} value={values[field.key]} act={act} />)}
          </div>
        )) : <p>It has no settings.</p>}
      </Section>

      <Section id="plugin-limits">
        {withLimits.length ? withLimits.map(({ id, name, limits }) => (
          <div key={id} className={styles.platform}><h3>{name}</h3><ul>{limits!.map((limit) => <li key={limit}>{limit}</li>)}</ul></div>
        )) : <p>None that we know of.</p>}
      </Section>

      <Section id="plugin-access">
        {packages.map((plugin) => {
          const { access } = plugin
          const declared = ACCESS.flatMap(([key, word]) => access[key].map((each) => `${word}: ${each}`))
            .concat((access.runs ?? []).map(({ program, use, least }) => `Runs: ${program}${least ? `, ${least} or later` : ''}. ${use}`))
          return (
            <div key={plugin.packageId} className={styles.document}>
              {named(plugin)}
              {declared.length ? <ul>{declared.map((each) => <li key={each}>{each}</li>)}</ul>
                : <p>It says it uses no files and no network.</p>}
              {access.env && access.env.length > 0 && (
                <>
                  <p>Environment variables it reads, if you set them:</p>
                  <ul>{access.env.map(({ name, use }) => <li key={name}><code>{name}</code>: {use}</li>)}</ul>
                </>
              )}
            </div>
          )
        })}
        <p className={styles.facts}>This is what the plugin declares. Operator doesn't enforce it.</p>
      </Section>

      <Section id="plugin-about">
        {packages.map((plugin) => (
          <Fragment key={plugin.packageId}>
            {named(plugin)}
            {plugin.packageId === agent.packageId ? <About document={document} /> : <OtherAbout packageId={plugin.packageId} />}
          </Fragment>
        ))}
      </Section>

      <Section id="plugin-log">
        {packages.map((plugin) => (
          <Fragment key={plugin.packageId}>
            {named(plugin)}
            <pre className={styles.log} tabIndex={0} role="group" aria-label={`Log of ${plugin.packageId}`}>
              {plugin.log.map(({ at, level, message }) => `${new Date(at).toLocaleTimeString()} ${level.toUpperCase()} ${message}`).join('\n') || 'Nothing yet.'}
            </pre>
          </Fragment>
        ))}
      </Section>
    </article>
  )
}

function About({ document }: { document: ReturnType<typeof usePluginDocument> }) {
  if (document === undefined) return null
  return document ? <div className={styles.document}><Document blocks={document.rest} /></div> : <p>This plugin has no document.</p>
}

/** The document of a package that only adds a client. Its first paragraph isn't at the top of the page. */
function OtherAbout({ packageId }: { packageId: string }) {
  const document = usePluginDocument(packageId)
  return (
    <>
      {document?.lead && <p><Words parts={document.lead} /></p>}
      <About document={document} />
    </>
  )
}
