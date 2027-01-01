import { createElement } from 'react'
import type { Block, Inline } from '../../../core/read-document'
import { Command } from './Command'
import styles from './Document.module.css'
import { ExternalLink } from '../../shell/ExternalLink'

/** Words with their emphasis, code and links. */
export const Words = ({ parts }: { parts: Inline[] }) => parts.map((part, at) => {
  if (typeof part === 'string') return part
  if (part.type === 'code') return <code key={at}>{part.text}</code>
  const inside = <Words parts={part.parts} />
  if (part.type === 'link') return <ExternalLink key={at} href={part.href}>{inside}</ExternalLink>
  return part.type === 'bold' ? <b key={at}>{inside}</b> : <i key={at}>{inside}</i>
})

/** A plugin's document, drawn with our own elements only. Its "##" comes under a section of the page. */
export const Document = ({ blocks }: { blocks: Block[] }) => blocks.map((block, at) => {
  switch (block.type) {
    case 'heading': return createElement(`h${Math.min(6, Math.max(3, block.level + 1))}`, { key: at }, <Words parts={block.parts} />)
    case 'paragraph': return <p key={at}><Words parts={block.parts} /></p>
    case 'code': return <Command key={at} text={block.text} />
    case 'list': {
      const items = block.items.map((item, each) => <li key={each}><Document blocks={item} /></li>)
      return block.start === undefined ? <ul key={at}>{items}</ul> : <ol key={at} start={block.start}>{items}</ol>
    }
    case 'table': return (
      <div key={at} className={styles.table} tabIndex={0} role="group" aria-label="Table">
        <table>
          <thead><tr>{block.head.map((cell, each) => <th key={each}><Words parts={cell} /></th>)}</tr></thead>
          <tbody>{block.rows.map((row, each) => <tr key={each}>{row.map((cell, column) => <td key={column}><Words parts={cell} /></td>)}</tr>)}</tbody>
        </table>
      </div>
    )
  }
})
