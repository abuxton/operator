/** An agent's letter, or its icon when the person prefers those and its plugin has one. Its name is always beside it. */
export function AgentMark({ sigil = '?', icon }: { sigil?: string; icon?: string }) {
  return icon ? <Icon path={icon} /> : <>{sigil}</>
}

/** A drawing made of lines, as tall as the text around it. */
export const Icon = ({ path }: { path: string }) => (
  <svg viewBox="0 0 24 24" width="1.15em" height="1.15em" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"
    style={{ verticalAlign: '-0.22em' }} aria-hidden="true"><path d={path} /></svg>
)
