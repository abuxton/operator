import type { Requirement } from '../../../core/contract'
import { Command } from './Command'
import { ExternalLink } from '../../shell/ExternalLink'
import styles from './Plugins.module.css'

/** What the person has to have or change, each with how, and how to undo it. Nothing here is ever run by Operator. */
export const Needs = ({ needs }: { needs: Requirement[] }) => needs.map(({ title, why, how, command, link, undo, undoCommand, optional }) => (
  <div key={title} role="group" aria-label={title} className={styles.need}>
    <h4>{title}{optional && <span className={styles.state}> OPTIONAL</span>}</h4>
    <p>{why}</p>
    <p>{how}{link && <> <ExternalLink href={link}>More about it</ExternalLink></>}</p>
    {command && <Command text={command} />}
    <p className={styles.facts}>To undo it: {undo}</p>
    {undoCommand && <Command text={undoCommand} />}
  </div>
))
